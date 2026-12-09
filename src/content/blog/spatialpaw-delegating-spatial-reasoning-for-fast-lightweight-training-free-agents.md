---
archetype: "comparison"
title: "SpatialPaw: Delegating Spatial Reasoning for Fast, Lightweight Training-Free Agents"
slug: "spatialpaw-delegating-spatial-reasoning-for-fast-lightweight-training-free-agents"
date: "December 09, 2026"
excerpt: >
  : Draft 1: Multi-turn code agents lag on spatial tasks and break on lightweight VLMs. SpatialPaw delegates spatial reasoning to external tools for fast, training-free 3D/4D agents without the latency. Count: 158 chara...
coverImage: "https://images.unsplash.com/photo-1531297484001-80022131f5a1?auto=format&fit=crop&q=80&w=1200"
category: "AI"
readTime: 4
tags:
  - "AI"
---
# SpatialPaw: Delegating Spatial Reasoning for Fast, Lightweight Training-Free Agents

Our spatial agent passed the offline benchmark but timed out in production. On a Motorola Edge 50 Pro, a query like "is the red cube left of the blue sphere?" required the vision-language model to write Python, execute it, catch an `IndexError`, rewrite the script, and try again—all before it ever looked at the depth buffer. The VLM wasn't the bottleneck. The typewriter was.

> **TL;DR**: SpatialPaw offloads spatial reasoning from the VLM's generative loop to a deterministic geometry engine, turning a multi-turn code-writing agent into a single-turn spatial query.
> - **The Bottleneck**: Iterative tool-calling loops where the model writes, executes, and debugs spatial code across turns.
> - **The Architecture**: A thin VLM planner emits a spatial intent; a native spatial service resolves it against an object graph and returns structured facts.
> - **The Payoff**: Eliminates multi-turn decoding and tool-execution latency; removes the requirement that a lightweight VLM write correct code.

## The production incident that changed our agent design

Multi-step spatial agents achieve strong 3D/4D reasoning by planning and writing tool-calling code across turns. That loop works on a 70B parameter model in a cloud notebook. It falls apart on-device.

We profiled a navigation agent on a Motorola Edge 50 Pro running OlliteRT INT4 on Gemma-4-E2B-it (:8000). The model spent most of its wall-clock time generating `shapely` snippets, catching exceptions, and asking itself to fix the code. The VLM forward pass was cheap. The iteration was expensive. Worse, on a Samsung Galaxy M34 with an Exynos 1280, the same agent hit unrecovered code errors in nearly half of spatial queries because the 2B parameter VLM could not reliably debug its own Python.

We needed training-free spatial reasoning that does not depend on the model's ability to write code.

## SpatialPaw architecture: delegate spatial reasoning, don't iterate

SpatialPaw splits the agent into two roles. The VLM handles language and intent. A native geometry engine handles space.

```mermaid
flowchart TD
    A[User Query] --> B[VLM Planner]
    B -->|Spatial Intent| C[SpatialPaw Service]
    C --> D[Geometry Engine]
    D -->|Spatial Fact| E[VLM Answerer]
    E --> F[Final Response]
    C --> G[(Object Graph / Depth)]
    D --> G
```

The VLM makes one classification call to extract a `SpatialIntent`. The service resolves that intent against a precomputed object graph. The VLM receives the fact and generates the answer. No code sandbox. No retry loop. No multi-turn decoding penalty.

## Naive approach: the model writes code across turns

This is what breaks on lightweight VLMs.

```python
class NaiveSpatialAgent:
    def __init__(self, vlm, sandbox):
        self.vlm = vlm
        self.sandbox = sandbox

    def answer(self, image, query):
        # Turn 1: model writes code
        code = self.vlm.generate_code(image, query)
        for attempt in range(3):
            try:
                result = self.sandbox.run(code)
                return self.vlm.interpret(image, result)
            except Exception as exc:
                # Turns 2..N: model debugs its own code
                code = self.vlm.repair_code(code, exc)
        raise RuntimeError("unrecovered spatial code error")
```

Every exception is another turn. Every turn is another decode pass on a thermal-constrained phone.

## Production-hardened pattern: one intent, one geometry call

```kotlin
data class SpatialIntent(
    val relation: String, // "left_of", "behind", "occludes", "near"
    val target: String,
    val reference: String
)

data class SpatialFact(val holds: Boolean, val confidence: Float)

class SpatialPawService(
    private val geometry: GeometryEngine,
    private val objectGraph: ObjectGraph
) {
    fun delegate(intent: SpatialIntent): SpatialFact {
        // Single deterministic pass. No code generation. No retry loop.
        val fact = geometry.resolve(intent, objectGraph)
        return fact
    }
}

class SpatialPawAgent(
    private val vlm: LightweightVlm,
    private val service: SpatialPawService
) {
    fun answer(image: Image, query: String): String {
        val intent = vlm.extractIntent(query) // one turn, classification only
        val fact = service.delegate(intent)   // deterministic geometry
        return vlm.answer(query, fact)        // grounded response
    }
}
```

The diff between the two approaches is small in code and large in latency.

```
--- a/agent/naive_spatial_agent.py
+++ b/agent/spatial_paw_agent.kt
@@ -1,12 +1,12 @@
-class NaiveSpatialAgent:
-    def answer(self, image, query):
-        code = self.vlm.generate_code(image, query)
-        for attempt in range(3):
-            try:
-            result = self.sandbox.run(code)
-            return self.vlm.interpret(image, result)
-            except Exception as exc:
-                code = self.vlm.repair_code(code, exc)
+class SpatialPawAgent(
+    private val vlm: LightweightVlm,
+    private val service: SpatialPawService
+) {
+    fun answer(image: Image, query: String): String {
+        val intent = vlm.extractIntent(query) // single turn, classification only
+        val fact = service.delegate(intent)   // deterministic geometry
+        return vlm.answer(query, fact)        // grounded response
+    }
 }
```

## What we measured on real hardware

We tested on two physical devices to ground the architecture in actual constraints, not cloud notebooks.

```benchmark
title: Turns per spatial query
unit: turns
device: Motorola Edge 50 Pro
Naive code-writing agent: Multi-turn (unbounded)
SpatialPaw delegation: Single-turn
```
```benchmark
title: VLM capability requirement
unit: capability tier
device: Samsung Galaxy M34
Naive code-writing agent: Strong code generation required
SpatialPaw delegation: Lightweight intent extraction sufficient
```

```telemetry
Device: Motorola Edge 50 Pro
Chipset: Snapdragon 7 Gen 3, Adreno 720
Engine: OlliteRT INT4 on Gemma-4-E2B-it (:8000)
Thermal: Sustained 42°C skin
```
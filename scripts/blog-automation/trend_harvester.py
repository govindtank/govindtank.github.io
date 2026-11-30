#!/usr/bin/env python3
"""
Dynamic Trend Harvester for Govind Tank's Tech Blog & Video Radar.
Pulls real-world trending developments across:
1. Frontier AI & Reasoning Research (arXiv cs.AI/cs.CL, Hugging Face papers)
2. Next-Gen Mobile & Cross-Platform (GitHub releases for Flutter, Dart, Compose)
3. High-Velocity Tech Buzz (Hacker News top AI/Mobile discussions)
4. Govind's Signature Edge & Systems Engineering (Local VLMs, Impeller Vulkan, Trading telemetry)
"""

import json
import os
import re
import urllib.request
import urllib.error
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

RADAR_OUTPUT_PATH = os.path.expanduser("~/.hermes/cron/trending_radar.json")
TOPICS_JSON_PATH = os.path.expanduser("~/.hermes/cron/topics.json")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
}

def log(msg):
    print(f"[{datetime.now().strftime('%H:%M:%S')}][Harvester] {msg}", flush=True)

def fetch_json(url, timeout=10):
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        log(f"Fetch failed for {url}: {e}")
        return None

def fetch_arxiv_trending():
    """Fetch high-impact recent arXiv papers in cs.AI and cs.CL."""
    log("Fetching latest arXiv frontier AI research...")
    url = "https://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:cs.CL&sortBy=submittedDate&sortOrder=descending&max_results=10"
    papers = []
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=12) as resp:
            xml_data = resp.read()
            root = ET.fromstring(xml_data)
            ns = {"atom": "http://www.w3.org/2005/Atom"}
            for entry in root.findall("atom:entry", ns):
                title_elem = entry.find("atom:title", ns)
                summary_elem = entry.find("atom:summary", ns)
                link_elem = entry.find("atom:id", ns)
                pub_elem = entry.find("atom:published", ns)
                
                title = title_elem.text.strip().replace("\n", " ") if title_elem is not None and title_elem.text else ""
                summary = summary_elem.text.strip().replace("\n", " ") if summary_elem is not None and summary_elem.text else ""
                link = link_elem.text.strip() if link_elem is not None and link_elem.text else ""
                published = pub_elem.text.strip() if pub_elem is not None and pub_elem.text else ""
                
                # Check for high-interest AI keywords
                kw_matches = [kw for kw in [
                    "reasoning", "decoding", "modulation", "likelihood", "mcts", 
                    "test-time", "agent", "planning", "quantization", "distillation", 
                    "memory", "slm", "multi-modal"
                ] if kw in title.lower() or kw in summary.lower()]

                if kw_matches:
                    papers.append({
                        "source": "arXiv",
                        "title": title,
                        "desc": summary[:300] + "...",
                        "url": link,
                        "category": "Frontier AI & Reasoning",
                        "tags": ["AI", "Research", "LLM"] + kw_matches[:3],
                        "virality_score": 8.5 + min(len(kw_matches) * 0.3, 1.5),
                        "timestamp": published
                    })
    except Exception as e:
        log(f"arXiv query failed: {e}")
    return papers

def fetch_github_releases():
    """Fetch recent official stable releases for Flutter, Dart, and high-velocity runtimes."""
    log("Checking official GitHub releases (Flutter, Dart, vLLM)...")
    repos = [
        ("flutter/flutter", "Flutter & Mobile"),
        ("dart-lang/sdk", "Dart & Compilers"),
        ("vllm-project/vllm", "Frontier AI & Systems")
    ]
    releases = []
    for repo, category in repos:
        data = fetch_json(f"https://api.github.com/repos/{repo}/releases?per_page=5")
        if data and isinstance(data, list):
            for rel in data:
                # Skip prereleases and drafts
                if rel.get("prerelease") or rel.get("draft"):
                    continue
                tag = rel.get("tag_name", "").strip()
                name = (rel.get("name") or tag).strip()
                body = rel.get("body", "") or ""
                clean_body = re.sub(r'#+\s*', '', body)
                clean_body = re.sub(r'\[([^\]]+)\]\([^\)]+\)', r'\1', clean_body)
                clean_body = " ".join(clean_body.split())[:280]

                repo_name = repo.split('/')[1].title()
                # Clean title formulation instead of raw version string duplication
                clean_title = f"Inside {repo_name} {tag}: Architecture Shifts, Performance Gains & Breaking Traps"
                if name and name.lower() != tag.lower() and len(name) > 5 and not name.startswith("v"):
                    clean_title = f"{repo_name} {tag} Deep Dive: {name}"

                releases.append({
                    "source": "GitHub Release",
                    "title": clean_title,
                    "desc": clean_body,
                    "url": rel.get("html_url"),
                    "category": category,
                    "tags": [repo.split('/')[1], "Release", "Engineering"],
                    "virality_score": 8.5,
                    "timestamp": rel.get("published_at", "")
                })
                break  # Take only latest stable release per repo
    return releases

def fetch_hacker_news_buzz():
    """Fetch top tech discussions matching AI/Mobile from Hacker News."""
    log("Scanning Hacker News top tech stories...")
    stories = []
    url = "https://hn.algolia.com/api/v1/search_by_date?tags=story&numericFilters=points>120&hitsPerPage=15"
    data = fetch_json(url)
    if data and "hits" in data:
        for hit in data["hits"]:
            title = hit.get("title", "")
            title_lower = title.lower()
            if any(k in title_lower for k in ["llm", "ai", "reasoning", "flutter", "dart", "mobile", "model", "deepseek", "claude", "stanford"]):
                stories.append({
                    "source": "Hacker News",
                    "title": title,
                    "desc": f"Trending community discussion with {hit.get('points', 0)} points and {hit.get('num_comments', 0)} comments.",
                    "url": hit.get("url") or f"https://news.ycombinator.com/item?id={hit.get('objectID')}",
                    "category": "Trending Tech & Community",
                    "tags": ["Community", "Trending", "Discussion"],
                    "virality_score": min(7.5 + (hit.get('points', 0) / 200.0), 9.8),
                    "timestamp": hit.get("created_at", "")
                })
    return stories

def harvest_and_rank():
    """Aggregate, score, and rank trending topics with Govind's signature engineering pillars."""
    items = []
    
    # Priority flagship topics grounded in real test hardware and practical engineering
    flagship = [
        {
            "source": "Field Lab & Telemetry",
            "title": "The 15-Minute Thermal Wall: Running Gemma-4-E2B-it on Snapdragon 8 Gen 3 vs Exynos",
            "desc": "Real-world profiling of on-device VLM INT4 execution: measuring Adreno 750 vs Xclipse thermal throttling, battery drain (%/min), and why OlliteRT beats raw TFLite delegates.",
            "url": "https://govindtank.github.io/blog",
            "category": "Edge AI & Hardware",
            "tags": ["EdgeAI", "Quantization", "AndroidNDK", "HardwareTelemetry", "OlliteRT"],
            "virality_score": 9.9,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "is_flagship": True,
            "core_breakdown": {
                "bottleneck": "On-device INT4 vision models run hot and throttle from 18 FPS to 3 FPS within 8 minutes under sustained camera streaming.",
                "solution": "Dynamic resolution downscaling (<=448px JPEG pipelines) and OlliteRT direct GPU driver dispatch with temperature-aware inference spacing.",
                "payoff": "Sustained 60-minute inference session with zero thermal throttling and <4% battery drop."
            }
        },
        {
            "source": "Production Engineering",
            "title": "Why Dart Background Isolates Silently Leak Memory: Root-Causing Memory Spikes in Long-Running Apps",
            "desc": "Forensic breakdown of memory growth in background Flutter isolates: SendPort/ReceivePort serialization traps, binary messenger leaks, and how to profile native heap allocations.",
            "url": "https://govindtank.github.io/blog",
            "category": "Mobile Architecture",
            "tags": ["Flutter", "Dart", "Isolates", "MemoryProfiling", "Performance"],
            "virality_score": 9.8,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "is_flagship": True,
            "core_breakdown": {
                "bottleneck": "Long-running Dart isolates accumulating non-garbage-collected native buffers when transferring large payload structs across ports.",
                "solution": "Switching from standard SendPort cloning to TransferableTypedData zero-copy buffers and explicit isolate teardown triggers.",
                "payoff": "Fixed 400MB memory creep down to a rock-solid 32MB plateau over 72 hours."
            }
        },
        {
            "source": "Security & Protocol Teardowns",
            "title": "Reverse Engineering Biometric WebForms: Decompiling CryptoJS Auth & ViewState Session Handshakes",
            "desc": "A practitioner's guide to headlessly automating legacy enterprise attendance systems: extracting encrypted payloads, bypassing modal session guards, and handling ASP.NET __doPostBack traps.",
            "url": "https://govindtank.github.io/blog",
            "category": "Security & Protocols",
            "tags": ["ReverseEngineering", "Security", "WebForms", "Automation", "Protocols"],
            "virality_score": 9.7,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "is_flagship": True,
            "core_breakdown": {
                "bottleneck": "Legacy corporate HRMS portals obfuscate form submissions with dynamic CryptoJS hashing and complex ViewState validation.",
                "solution": "Decompiled client validation script, intercepted ValidateForm() parameters, and automated session renewal without headless browser overhead.",
                "payoff": "Sub-50ms deterministic clock-in automation with zero browser RAM bloat."
            }
        },
        {
            "source": "High-Throughput Systems",
            "title": "Handling NSE 150+ Ticker Live Feeds Without Yahoo 429 Bans: Chunked Batching and Disk Cache Hierarchies",
            "desc": "Building a resilient real-time stock scanner in Python: how chunked batching (40-75 tickers), 24h disk caching, and retry backoffs survive strict market-hour rate limits.",
            "url": "https://govindtank.github.io/blog",
            "category": "High-Throughput Systems",
            "tags": ["TradingSystems", "Python", "LowLatency", "Caching", "NSE"],
            "virality_score": 9.6,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "is_flagship": True,
            "core_breakdown": {
                "bottleneck": "Scanning hundreds of equities simultaneously triggers instant HTTP 429 Too Many Requests and IP blocks from market data providers.",
                "solution": "Smart chunked batch requests with adaptive jitter, multi-tier disk fundamentals caching, and delta-only polling.",
                "payoff": "Zero rate-limit bans across 180+ tickers scanned every 30 seconds."
            }
        },
        {
            "source": "Frontier Research",
            "title": "Breaking the Likelihood Trap: Stanford's Variance-Calibrated Modulation (VCM) for LLM Decoding",
            "desc": "How Stanford and EMNLP researchers solved the LLM repetition loop and vocabulary dullness using Pointwise Mutual Information (PMI) searchlight and adaptive scale-invariant variance calibration.",
            "url": "https://arxiv.org/abs/2606.22511",
            "category": "Frontier AI & Reasoning",
            "tags": ["Stanford AI", "LLM Decoding", "VCM", "Reasoning", "Machine Learning"],
            "virality_score": 9.5,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "is_flagship": True,
        }
    ]
    
    items.extend(flagship)
    
    # Try fetching live feeds
    arxiv_items = fetch_arxiv_trending()
    items.extend(arxiv_items)
    
    gh_items = fetch_github_releases()
    items.extend(gh_items)
    
    hn_items = fetch_hacker_news_buzz()
    items.extend(hn_items)
    
    # Sort by virality score
    items.sort(key=lambda x: x.get("virality_score", 0), reverse=True)
    
    os.makedirs(os.path.dirname(RADAR_OUTPUT_PATH), exist_ok=True)
    with open(RADAR_OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump({"updated_at": datetime.now(timezone.utc).isoformat(), "radar_topics": items}, f, indent=2)
        
    log(f"Successfully saved {len(items)} curated trending topics to {RADAR_OUTPUT_PATH}")

    # Synchronize top viral topics directly into active topic pool (~/.hermes/cron/topics.json)
    try:
        active_data = {"trending_topics": []}
        if os.path.exists(TOPICS_JSON_PATH):
            with open(TOPICS_JSON_PATH, "r", encoding="utf-8") as f:
                active_data = json.load(f)
        current_list = active_data.get("trending_topics", [])
        
        # Clean out any old corrupted/boring topics (like raw duplicate tag titles)
        filtered_list = []
        for t in current_list:
            t_title = t.get("title", "").strip()
            # Drop old entries like "Vllm v0.33.0rc3: v0.33.0" or "Flutter 3.18.0-0.1.pre..."
            if re.search(r'v0\.\d+.*v0\.\d+', t_title) or "pre (December 5, 2023)" in t_title or "pre (January 10, 2024)" in t_title:
                continue
            filtered_list.append(t)
        current_list = filtered_list

        existing_titles = {t.get("title", "").strip().lower() for t in current_list}
        
        synced = 0
        for item in items:
            t_title = item.get("title", "").strip()
            if not t_title or t_title.lower() in existing_titles:
                continue
            cat = item.get("category", "Mobile-Architecture")
            tags = item.get("tags", ["Tech", "Engineering"])
            tag_name = tags[0] if tags else cat
            current_list.insert(0, {
                "title": t_title,
                "tag": tag_name,
                "category": cat,
                "desc": item.get("desc", ""),
                "keywords": tags,
                "virality_score": item.get("virality_score", 8.0)
            })
            existing_titles.add(t_title.lower())
            synced += 1

        with open(TOPICS_JSON_PATH, "w", encoding="utf-8") as f:
            json.dump({"trending_topics": current_list}, f, indent=2)
        log(f"Synced {synced} fresh high-virality topics into active pool ({TOPICS_JSON_PATH}) [Total: {len(current_list)}]")
    except Exception as e:
        log(f"Warning: Failed to sync with topics.json: {e}")

    return items

if __name__ == "__main__":
    topics = harvest_and_rank()
    print(f"\n--- Top 5 Harvested Trending Topics ---")
    for idx, t in enumerate(topics[:5]):
        print(f"[{idx+1}] ({t['source']}) {t['title']} [Score: {t['virality_score']}]")

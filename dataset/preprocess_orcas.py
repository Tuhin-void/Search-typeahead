#!/usr/bin/env python3
"""
One-time preprocessing script for the ORCAS dataset.

Downloads the ORCAS click data, aggregates query frequencies,
filters rare queries, samples up to 200k, writes queries.csv.

The click data file (orcas.tsv.gz) has 18.8M rows, each connecting
a query to a document. Repeated queries = higher frequency.

Dataset: ORCAS - https://microsoft.github.io/msmarco/ORCAS.html
File: orcas.tsv.gz (330MB, 18.8M rows)
Format: qid<TAB>query<TAB>did<TAB>url

Usage:
  python3 preprocess_orcas.py

Output:
  dataset/queries.csv  (query,count format, 100k+ rows)
"""

import csv
import gzip
import os
import random

DOWNLOAD_DIR = os.path.join(os.path.dirname(__file__), "raw")
OUTPUT_PATH = os.path.join(os.path.dirname(__file__), "queries.csv")
CLICKS_URL = "https://msmarco.z22.web.core.windows.net/msmarcoranking/orcas.tsv.gz"
LOCAL_GZ = os.path.join(DOWNLOAD_DIR, "orcas.tsv.gz")

MIN_COUNT = 2
SAMPLE_SIZE = 200000
RANDOM_SEED = 42


def download_dataset():
    import urllib.request

    os.makedirs(DOWNLOAD_DIR, exist_ok=True)

    if not os.path.exists(LOCAL_GZ):
        print(f"Downloading ORCAS click data from {CLICKS_URL}...")
        print("This file is ~330MB, may take a few minutes...")
        urllib.request.urlretrieve(CLICKS_URL, LOCAL_GZ)
        print(f"Downloaded to {LOCAL_GZ}")
    else:
        print(f"Already downloaded: {LOCAL_GZ}")

    return LOCAL_GZ


def count_queries(gz_path):
    from collections import Counter

    counter = Counter()

    print("Reading and counting queries (this takes a few minutes)...")
    with gzip.open(gz_path, "rt", encoding="utf-8", errors="replace") as f:
        for line in f:
            parts = line.strip().split("\t")
            if len(parts) >= 2:
                query = parts[1].strip().lower()
                if query:
                    counter[query] += 1

    return counter


def write_csv(counter, output_path):
    filtered = {q: c for q, c in counter.items() if c >= MIN_COUNT}

    print(f"Queries with count >= {MIN_COUNT}: {len(filtered)}")
    print(f"Top 10: {sorted(filtered.items(), key=lambda x: x[1], reverse=True)[:10]}")

    items = list(filtered.items())

    if len(items) > SAMPLE_SIZE:
        random.seed(RANDOM_SEED)
        items = random.sample(items, SAMPLE_SIZE)
        print(f"Sampled down to {SAMPLE_SIZE} queries")
    else:
        print(f"Using all {len(items)} filtered queries")

    items.sort(key=lambda x: x[1], reverse=True)

    with open(output_path, "w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f, quoting=csv.QUOTE_MINIMAL)
        writer.writerow(["query", "count"])
        for query, count in items:
            writer.writerow([query, count])

    print(f"Wrote {len(items)} queries to {output_path}")


def main():
    import sys

    gz_path = download_dataset()
    counter = count_queries(gz_path)
    print(f"Total unique queries: {len(counter)}")

    if len(counter) < 100000:
        print(f"ERROR: fewer than 100k unique queries!")
        sys.exit(1)

    write_csv(counter, OUTPUT_PATH)


if __name__ == "__main__":
    main()

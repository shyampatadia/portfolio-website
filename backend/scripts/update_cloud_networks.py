"""
Refresh app/core/cloud_networks.py: the address ranges of hosting companies, where robots run and
people don't browse from. Uses RIPEstat's public routing data. Run now and then from backend/:

    python scripts/update_cloud_networks.py

Left out on purpose: Cloudflare, Akamai and Fastly, because iPhones with iCloud Private Relay
reach sites through them.
"""
import ipaddress
import json
import textwrap
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

NETWORKS = {
    16509: "Amazon", 14618: "Amazon", 8075: "Microsoft", 396982: "Google Cloud", 15169: "Google",
    132203: "Tencent", 45090: "Tencent", 45102: "Alibaba", 37963: "Alibaba", 136907: "Huawei Cloud",
    55990: "Huawei Cloud", 138699: "ByteDance", 396986: "ByteDance", 14061: "DigitalOcean",
    16276: "OVH", 24940: "Hetzner", 213230: "Hetzner", 63949: "Linode", 20473: "Vultr",
    31898: "Oracle", 51167: "Contabo", 60781: "Leaseweb", 30633: "Leaseweb", 32934: "Meta",
}
URL = "https://stat.ripe.net/data/announced-prefixes/data.json?resource=AS{}"


def prefixes(asn):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(URL.format(asn), timeout=45) as reply:
                return [row["prefix"] for row in json.load(reply)["data"]["prefixes"]]
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2)


def main():
    with ThreadPoolExecutor(4) as pool:
        found = [ipaddress.ip_network(p) for group in pool.map(prefixes, NETWORKS) for p in group]
    lines = []
    for version in (4, 6):
        nets = [n for n in found if n.version == version]
        if len(nets) < 500:
            raise SystemExit(f"Only {len(nets)} IPv{version} ranges came back; keeping the old file.")
        lines += [str(n) for n in ipaddress.collapse_addresses(nets)]
    body = "\n".join(textwrap.wrap(" ".join(lines), 110, break_long_words=False, break_on_hyphens=False))
    Path("app/core/cloud_networks.py").write_text(
        '"""Address ranges of hosting companies. Written by scripts/update_cloud_networks.py."""\n'
        f'RANGES = """\n{body}\n""".split()\n', encoding="utf-8")
    print(len(found), "ranges merged into", len(lines))


if __name__ == "__main__":
    main()

import json
import re
import sys
import time
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from xml.etree import ElementTree


SITE = "https://sjec.ac.in"
SITEMAP = f"{SITE}/sitemap.xml"
OUTPUT = Path(__file__).resolve().parents[1] / "data" / "staff-directory.json"


def fetch(url):
    request = Request(url, headers={"User-Agent": "SJEC-Campus-Navigator/1.0"})
    for attempt in range(4):
        try:
            with urlopen(request, timeout=30) as response:
                return response.read()
        except HTTPError as error:
            if error.code != 429 and error.code < 500:
                raise
        except URLError:
            pass
        if attempt < 3:
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Unable to fetch official SJEC source after retries: {url}")


class DirectoryParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth = 0
        self.section = None
        self.section_depth = None
        self.card = None
        self.card_depth = None
        self.capture = None
        self.capture_text = []
        self.staff = []
        self.table_row = None
        self.table_cell = None
        self.admin_staff = []

    def handle_starttag(self, tag, raw_attrs):
        attrs = dict(raw_attrs)
        if tag == "div" and attrs.get("id") in ("teaching", "technical"):
            self.section = attrs["id"]
            self.section_depth = self.depth + 1
        if tag == "div" and "profile-card" in attrs.get("class", "").split():
            self.card = {"category": self.section or "teaching"}
            self.card_depth = self.depth + 1
        if self.card and tag in ("h3", "p", "a"):
            self.capture = tag
            self.capture_text = []
            if tag == "a":
                self.card["profile_url"] = attrs.get("href", "")
        if tag == "tr":
            self.table_row = []
        elif tag in ("td", "th") and self.table_row is not None:
            self.table_cell = []
        self.depth += 1

    def handle_endtag(self, tag):
        if self.capture == tag and self.card:
            value = re.sub(r"\s+", " ", "".join(self.capture_text)).strip()
            if tag == "h3":
                self.card["name"] = value
            elif tag == "p":
                self.card["designation"] = value
            self.capture = None
            self.capture_text = []
        if tag in ("td", "th") and self.table_cell is not None and self.table_row is not None:
            self.table_row.append(re.sub(r"\s+", " ", "".join(self.table_cell)).strip())
            self.table_cell = None
        if tag == "tr" and self.table_row is not None:
            if len(self.table_row) >= 2 and self.table_row[0].lower() != "name":
                self.admin_staff.append(self.table_row[:2])
            self.table_row = None
        if tag == "div" and self.card and self.card_depth == self.depth:
            self.staff.append(self.card)
            self.card = None
            self.card_depth = None
        if tag == "div" and self.section and self.section_depth == self.depth:
            self.section = None
            self.section_depth = None
        self.depth = max(0, self.depth - 1)

    def handle_data(self, data):
        if self.capture:
            self.capture_text.append(data)
        if self.table_cell is not None:
            self.table_cell.append(data)


def department_label(url):
    slug = url.rstrip("/").rsplit("/", 1)[-1]
    aliases = {
        "ai-ml": "Artificial Intelligence & Machine Learning",
        "computer-science-engineering-data-science": "Computer Science & Engineering (Data Science)",
        "computer-science-and-business-systems": "Computer Science & Business Systems",
        "computer-science": "Computer Science & Engineering",
        "electronics-communication": "Electronics & Communication Engineering",
        "electronics-engineering-vlsi-design-and-technology": "Electronics Engineering (VLSI Design & Technology)",
        "electrical-electronics": "Electrical & Electronics Engineering",
        "master-of-business-administration": "Master of Business Administration",
        "mba-iev": "MBA - Innovation, Entrepreneurship & Venture Development",
        "master-of-computer-applications": "Master of Computer Applications",
        "humanities-department": "Humanities",
    }
    return aliases.get(slug, slug.replace("-", " ").title())


def normalize(value):
    return re.sub(r"[^a-z0-9]+", "", value.casefold())


def main():
    urls = ElementTree.fromstring(fetch(SITEMAP))
    department_urls = sorted({
        node.text.rstrip("/")
        for node in urls.iter()
        if node.tag.endswith("loc")
        and node.text
        and "/department/" in node.text
        and node.text.rstrip("/").count("/") == 4
    })
    if not department_urls:
        raise RuntimeError(f"No SJEC department pages found in {SITEMAP}")

    records = []
    seen = set()
    for url in department_urls:
        parser = DirectoryParser()
        try:
            parser.feed(fetch(url).decode("utf-8", errors="replace"))
        except Exception as error:
            raise RuntimeError(f"Could not read official department page {url}: {error}") from error
        department = department_label(url)
        for person in parser.staff:
            name = person.get("name", "").strip()
            designation = person.get("designation", "").strip()
            category = "teaching" if person.get("category") == "teaching" else "support"
            if not name or not designation:
                continue
            key = (normalize(name), category, department)
            if key in seen:
                continue
            seen.add(key)
            profile = person.get("profile_url", "")
            profile_url = f"{SITE}{profile}" if profile.startswith("/") else profile
            if not profile_url.startswith(f"{SITE}/faculty/"):
                profile_url = None
            records.append({
                "name": name,
                "designation": designation,
                "department": department,
                "category": category,
                "source_url": url,
                "profile_url": profile_url,
            })

    admin_url = f"{SITE}/administrative-supportive-staff"
    admin_parser = DirectoryParser()
    try:
        admin_parser.feed(fetch(admin_url).decode("utf-8", errors="replace"))
    except Exception as error:
        raise RuntimeError(f"Could not read official staff page {admin_url}: {error}") from error
    for name, designation in admin_parser.admin_staff:
        if not name or not designation:
            continue
        key = (normalize(name), "support", "Administrative/Supportive Staff")
        if key in seen:
            continue
        seen.add(key)
        records.append({
            "name": name,
            "designation": designation,
            "department": "Administrative/Supportive Staff",
            "category": "support",
            "source_url": admin_url,
            "profile_url": None,
        })

    if not records:
        raise RuntimeError("The SJEC pages were reachable, but no staff records were parsed.")
    records.sort(key=lambda item: (item["department"].casefold(), item["category"], item["name"].casefold()))
    result = {
        "source": SITE,
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "records": records,
    }
    with OUTPUT.open("w", encoding="utf-8") as output:
        json.dump(result, output, ensure_ascii=False, indent=2)
        output.write("\n")
    counts = {}
    for record in records:
        counts[record["category"]] = counts.get(record["category"], 0) + 1
    print(f"Wrote {len(records)} current public SJEC records to {OUTPUT}: {counts}")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"Staff import failed: {error}", file=sys.stderr)
        raise

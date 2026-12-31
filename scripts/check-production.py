"""Check public release dependencies. --report writes one labelled test diagnostic."""
import argparse
import json
import sys
from urllib.error import HTTPError
from urllib.request import Request, urlopen

BASE = "https://small-poles.vercel.app"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--report", action="store_true", help="Write one synthetic report to private production storage")
args = parser.parse_args()


def check(path, verify, data=None):
    headers = {"Origin": BASE, "Content-Type": "application/json"} if data else {}
    req = Request(BASE + path, data=json.dumps(data).encode() if data else None, headers=headers)
    try:
        try:
            response = urlopen(req, timeout=15)
        except HTTPError as error:
            response = error
        with response:
            ok = verify(response)
            print(path, response.status, "PASS" if ok else "FAIL")
            return ok
    except (ValueError, OSError, KeyError, TypeError) as exc:
        print(path, "ERROR", type(exc).__name__)
        return False


def site(response):
    headers = response.headers
    return (response.status == 200 and headers.get("X-Frame-Options") == "DENY"
            and headers.get("X-Content-Type-Options") == "nosniff"
            and "https://nrveiadqpepdkngthkvy.supabase.co" in headers.get("Content-Security-Policy", "")
            and b'id="account-open"' in response.read())


def relay(response):
    if response.status != 200:
        return False
    for server in json.load(response)["iceServers"]:
        urls = server["urls"]
        if (server.get("credential") and server.get("username")
                and any(url.startswith(("turn:", "turns:")) for url in ([urls] if isinstance(urls, str) else urls))):
            return True
    return False


results = [check("/", site),
           check("/privacy.html", lambda r: r.status == 200 and b'id="delete"' in r.read()),
           check("/api/turn", relay)]
if args.report:
    results.append(check("/api/crash", lambda r: r.status == 204,
                         {"what": "[release check] Synthetic report, no player crash", "version": "release-check"}))
sys.exit(0 if all(results) else 1)

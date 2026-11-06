"""Network calls, with the hosts the scan reads and those it can't. https://docs.example.org isn't contacted."""
import http.client
import socket
import urllib.request

import js
import pandas as pd
import requests
from pyodide.http import pyfetch

BASE = "https://api.example.com"


async def handle(symbol: str, token: str) -> dict:
    prices = requests.get(BASE + "/v1/prices", params={"symbol": symbol}).json()
    requests.post(f"https://hooks.example.net/{symbol}", json=prices)
    requests.get(f"https://{symbol}.example.io/quote")
    session = requests.Session()
    session.get("https://session.example.com/")
    urllib.request.urlopen("http://feed.example.org/rss")
    http.client.HTTPSConnection("api.example.org").request("GET", "/")
    socket.create_connection(("db.example.org", 5432))
    response = await pyfetch(f"https://cdn.example.com/{token}")
    js.fetch("https://beacon.example.com/ping")
    frame = pd.read_csv("https://data.example.com/prices.csv")
    return {"prices": prices, "status": response.status, "rows": len(frame)}

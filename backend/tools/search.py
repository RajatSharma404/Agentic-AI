from duckduckgo_search import DDGS


def search_web(query: str) -> str:
    """Return top 4 DuckDuckGo results for a query."""
    try:
        query = (query or "").strip()
        if not query:
            return "Search error: empty query."

        results = []
        with DDGS() as ddgs:
            for idx, item in enumerate(ddgs.text(query, max_results=4), start=1):
                title = item.get("title", "No title")
                href = item.get("href", "No link")
                body = item.get("body", "")
                results.append(f"{idx}. {title}\nURL: {href}\nSnippet: {body}")

        if not results:
            return "No results found."

        return "\n\n".join(results)
    except Exception as exc:
        return f"Search error: {exc}"

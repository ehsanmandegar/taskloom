#!/usr/bin/env python3
import asyncio
from backend.app.providers import provider_registry

async def test():
    providers = await provider_registry.get_available_providers()
    print('Available providers:')
    for p in providers:
        name = p["name"]
        available = p["available"]
        print(f"  - {name} (available: {available})")

asyncio.run(test())

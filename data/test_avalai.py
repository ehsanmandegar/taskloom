import asyncio
import os
import sys
from pathlib import Path

# Add backend to path
sys.path.insert(0, str(Path(__file__).parent.parent / "backend"))

from app.services import OpenAICodingAgent
from dotenv import load_dotenv

load_dotenv()

async def main():
    agent = OpenAICodingAgent(
        api_key=os.environ["AVALAI_API_KEY"],
        base_url=os.environ["AVALAI_BASE_URL"],
        model=os.environ["AVALAI_MODEL"],
    )
    
    messages = [
        {"role": "system", "content": "You are a helpful coding agent."},
        {"role": "user", "content": "List files in 'frontend/src' directory."},
    ]
    
    print("Running Avalai agent...")
    response, changes = await agent.run(
        messages=messages,
        workdir=Path(__file__).parent.parent,  # taskloom root
    )
    
    print(f"\n✅ Response: {response}")
    print(f"Changes: {changes}")

if __name__ == "__main__":
    asyncio.run(main())

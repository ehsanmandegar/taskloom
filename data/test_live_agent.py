"""Test: does OllamaCodingAgent actually call tools when asked to read a file?"""
import asyncio, sys
sys.path.insert(0, 'c:/taskloom')
from pathlib import Path
from backend.app.services import OllamaCodingAgent

WORKDIR = Path('c:/taskloom')

async def main():
    agent = OllamaCodingAgent(base_url='http://localhost:11434', model='deepseek-coder:6.7b')
    messages = [
        {"role": "system", "content": "You are a helpful coding agent."},
        {"role": "user", "content": "List files in 'frontend/src' directory."},
    ]
    print("Running agent...")
    response, changes = await agent._call_ollama_with_tools(
        messages, agent.tools, WORKDIR,
        extra_read_dirs=[Path('c:/taskloom/data/self-improvement/frontend')]
    )
    print("=== changes:", changes)
    print("=== response (last 500):", response[-500:])

asyncio.run(main())

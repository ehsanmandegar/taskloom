import requests
import json

r = requests.get('http://localhost:8000/api/sdlc/tasks')
tasks = r.json()

print(f"Found {len(tasks)} tasks\n")

for i, t in enumerate(tasks[:5]):
    print(f"Task #{i+1}:")
    print(f"  base_task.id: {t.get('base_task', {}).get('id', 'N/A')}")
    print(f"  base_task.task_id: {t.get('base_task', {}).get('task_id', 'N/A')}")
    print(f"  title: {t.get('title', 'N/A')}")
    print(f"  sdlc_status: {t.get('sdlc_status', 'N/A')}")
    print(f"  current_stage: {t.get('current_stage', 'N/A')}")
    print()

# Get the first running task
running_task = next((t for t in tasks if t.get('sdlc_status') not in ['done', 'failed']), None)
if running_task:
    task_id = running_task.get('base_task', {}).get('id')
    print(f"\nTrying to fetch task by ID: {task_id}")
    r2 = requests.get(f'http://localhost:8000/api/tasks/{task_id}')
    print(f"Response status: {r2.status_code}")
    if r2.status_code == 200:
        print(f"Success! Task data available at /api/tasks/{task_id}")

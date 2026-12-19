# N8N Stage

[کتاب دانش فارسی](../knowledge/n8n/README.md) · [درخت پروژه](../knowledge/tree.md)

## Overview

The N8N Stage owns workflow automation and integration definitions for TaskLoom. N8N is a workflow automation tool that connects different services and APIs through visual workflow definitions.

## Responsibility

N8N owns:

- **Workflow Definitions**: Visual workflow specifications and configurations
- **Integration Logic**: Connections between TaskLoom and external services
- **Automation Workflows**: Background tasks, scheduled operations, event-driven processes
- **Webhook Handlers**: HTTP endpoints for external service callbacks
- **Data Transformations**: Mapping and transforming data between services
- **N8N Testing**: Workflow validation and integration testing

## Directory Structure

```
n8n/
├── workflows/
│   └── ...                     # N8N workflow JSON files
│
├── docs/
│   ├── development-guide.md    # N8N development guide
│   └── workflow-guide.md       # Workflow creation and management
│
└── README.md                   # This file
```

## Workflow Categories

### Automation Workflows
- Scheduled tasks
- Background processing
- Periodic cleanup operations
- Data synchronization

### Integration Workflows
- GitHub webhook handlers
- GitLab webhook handlers
- External API integrations
- Third-party service connections

### Notification Workflows
- Status updates
- Alert notifications
- Report generation
- Event broadcasting

## For N8N Agents

When working on an N8N task:

1. **Read Documentation First**:
   - Review `docs/development-guide.md` for N8N development practices
   - Review `docs/workflow-guide.md` for workflow patterns
   - Review relevant Analysis specifications from `../analysis/docs/workflows/`

2. **Follow Workflow Patterns**:
   - Use consistent naming conventions
   - Document workflow purpose and trigger conditions
   - Implement error handling in workflows
   - Test workflows before deployment

3. **N8N-Specific Concerns**:
   - Credential management (API keys, tokens)
   - Webhook security
   - Rate limiting and retry logic
   - Error notifications

### Required Reading for N8N Tasks

Before starting any N8N task, read:
- `docs/development-guide.md` - N8N development practices
- `docs/workflow-guide.md` - Workflow patterns and best practices
- `../analysis/docs/workflows/` - Overall workflow specifications
- `../analysis/docs/architecture/architecture.md` - System architecture

### Workflow Development

```bash
# Install N8N (if not already installed)
npm install -g n8n

# Start N8N
n8n start

# Access UI: http://localhost:5678

# Export workflow
n8n export:workflow --id=<workflow-id> --output=workflows/

# Import workflow
n8n import:workflow --input=workflows/<workflow-file>
```

## Dependencies

N8N depends on:

- **Analysis**: For workflow specifications and integration requirements
- **Backend**: For TaskLoom API endpoints and webhooks
- **Node.js**: N8N runtime environment
- **External Services**: Third-party APIs and services being integrated

N8N is depended on by:

- **Backend**: For workflow automation triggered by backend events
- **External Services**: That trigger workflows via webhooks

## Repository Strategy

This is a **logical repository** within TaskLoom's Monorepo structure.

- **Physical Repository**: TaskLoom (single Git repository)
- **Logical Repository Root**: `n8n/`
- **Working Directory**: `n8n/` for N8N Agent tasks
- **Branch Pattern (Monorepo)**: `{task-id}-n8n` (e.g., `STSC-1001-n8n`)

In Multi-Repository mode, N8N would be a separate physical Git repository.

## Workflow Management

### Creating Workflows

1. Design workflow in N8N UI
2. Test workflow with sample data
3. Export workflow definition
4. Save to `workflows/` directory
5. Document workflow purpose and triggers

### Workflow Naming

```
<category>-<purpose>-<version>.json

Examples:
- automation-task-cleanup-v1.json
- integration-github-webhook-v2.json
- notification-status-update-v1.json
```

### Workflow Documentation

Each workflow should have:
- Purpose and description
- Trigger conditions
- Expected inputs
- Expected outputs
- Error handling strategy
- Dependencies on other workflows or services

## Testing Strategy

N8N tests validate:

- **Workflow Execution**: Workflows execute without errors
- **Integration**: External services are called correctly
- **Data Transformation**: Data is transformed as expected
- **Error Handling**: Errors are handled gracefully
- **Webhook Security**: Webhooks validate authentication

N8N tests do NOT validate:

- **Backend Business Logic** (Backend's responsibility)
- **Frontend Behavior** (Frontend's responsibility)
- **End-to-End User Workflows** (QA's responsibility)

## Security Considerations

### Credential Management

- Store credentials in N8N credential store, not in workflow definitions
- Use environment-specific credentials (dev, production)
- Rotate credentials regularly
- Never commit credentials to Git

### Webhook Security

- Validate webhook signatures
- Use HTTPS for webhook endpoints
- Implement rate limiting
- Log and monitor webhook activity

### API Keys

- Use API keys with minimal required permissions
- Monitor API usage and quotas
- Implement retry logic with exponential backoff
- Handle API errors gracefully

## Monitoring and Logging

### Workflow Execution Logs

- Monitor workflow execution success/failure rates
- Track execution time and performance
- Alert on repeated failures
- Review error logs regularly

### Integration Health

- Monitor external service availability
- Track API rate limits and usage
- Alert on integration failures
- Maintain fallback strategies

## Common Patterns

### Webhook Handler

```
1. Webhook Trigger
2. Validate Signature
3. Parse Payload
4. Process Data
5. Call TaskLoom API
6. Return Response
7. Error Handling
```

### Scheduled Task

```
1. Schedule Trigger (cron)
2. Query TaskLoom API
3. Process Results
4. Transform Data
5. Update Records
6. Send Notifications
7. Log Results
```

### Integration Flow

```
1. Event Trigger
2. Fetch Data from Source
3. Transform Data
4. Validate Data
5. Call Target API
6. Handle Response
7. Error Recovery
```

## Related Documentation

- **Overall Workflows**: `../analysis/docs/workflows/`
- **Backend API**: `../analysis/docs/specifications/api.md`
- **System Architecture**: `../analysis/docs/architecture/architecture.md`

## Future Enhancements

- Workflow versioning strategy
- Automated workflow testing
- Workflow deployment automation
- Integration test suite
- Performance monitoring dashboard


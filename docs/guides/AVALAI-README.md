# AVALAI Integration for TaskLoom

## Overview

AVALAI is now fully integrated into TaskLoom as a runtime adapter, allowing you to use AVALAI's GPT models alongside Codex, Claude, and Ollama.

## Quick Start

### 1. Configure API Key

Add to your `.env` file:

```env
AVALAI_API_KEY=your-api-key-here
AVALAI_BASE_URL=https://api.avalai.ir/v1
AVALAI_MODEL=gpt-6.1-terra
```

### 2. Use in Project Configuration

```json
{
  "ai_settings": {
    "default_provider": "avalai",
    "default_model": "gpt-6.1-terra"
  }
}
```

## Features

✅ **OpenAI-Compatible API** - Works with standard OpenAI API format  
✅ **Multiple Models** - Access to GPT-6.1 Terra, GPT-4, GPT-3.5 Turbo, and more  
✅ **Streaming Support** - Real-time response streaming  
✅ **Tool Calling** - Full function/tool calling capabilities  
✅ **Multi-Provider** - Combine with Codex, Claude, and Ollama  

## Architecture

The AVALAI integration consists of:

1. **`avalai_runtime_adapter.py`** - Runtime adapter implementing the RuntimeAdapter interface
2. **`AvalaProvider`** in `providers.py` - Provider interface for AVALAI
3. **Runtime Registry** - Automatic registration and discovery
4. **Configuration Resolver** - Intelligent model and provider selection

## Multi-Model Configuration

### Example: Use Different Models for Different Stages

```json
{
  "ai_settings": {
    "stage_providers": {
      "analysis": {
        "provider": "codex",
        "model": "codex"
      },
      "backend": {
        "provider": "claude",
        "model": "claude-sonnet-4-5"
      },
      "frontend": {
        "provider": "ollama",
        "model": "opencode-hermes"
      },
      "n8n": {
        "provider": "avalai",
        "model": "gpt-6.1-terra"
      }
    }
  }
}
```

## Available Models

| Model | Description | Use Case |
|-------|-------------|----------|
| `gpt-6.1-terra` | AVALAI's flagship model | General purpose, balanced |
| `gpt-4` | OpenAI GPT-4 | Complex analysis |
| `gpt-4-turbo` | Faster GPT-4 | Rapid development |
| `gpt-3.5-turbo` | Fast and cost-effective | Testing, drafts |

## Execution Profiles

AVALAI comes with a pre-configured execution profile:

```python
from app.execution_profiles import profile_manager

# Use AVALAI profile
profile = profile_manager.get("avalai")
```

## Testing

Run the test suite:

```bash
cd backend

# Unit tests (mocked)
pytest tests/test_avalai_runtime.py -v

# Integration tests (requires API key)
pytest tests/test_avalai_runtime.py -v -m integration
```

## Troubleshooting

### "AVALAI_API_KEY not configured"

**Solution**: Set `AVALAI_API_KEY` in your `.env` file

### "Cannot connect to AVALAI"

**Solutions**:
- Check internet connection
- Verify `AVALAI_BASE_URL` is correct
- Check AVALAI service status

### "HTTP 401: Unauthorized"

**Solutions**:
- Verify API key is valid
- Check API key hasn't expired
- Ensure API key has proper permissions

## Comparison with Other Providers

| Feature | AVALAI | Codex | Claude | Ollama |
|---------|--------|-------|--------|--------|
| API Key Required | ✅ | ✅ | ✅ | ❌ |
| Local Execution | ❌ | ❌ | ❌ | ✅ |
| Speed | ⚡⚡⚡ | ⚡⚡ | ⚡⚡⚡ | ⚡⚡⚡⚡ |
| Code Quality | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ |
| Cost | 💰💰 | 💰💰💰 | 💰💰💰 | Free |
| Streaming | ✅ | ✅ | ✅ | ✅ |
| Tool Calling | ✅ | ✅ | ✅ | ✅ |

## Best Practices

1. **Use stage-specific configuration** - Different models for different stages
2. **Cost optimization** - Use GPT-3.5 for simple tasks, GPT-4 for critical work
3. **Local development** - Use Ollama for dev, AVALAI for production
4. **Security** - Never commit API keys, use `.env` files

## Documentation

- [Persian Guide (راهنمای فارسی)](./AVALAI-GUIDE-FA.md)
- [Multi-Model Configuration Example](../examples/example-multi-model-config.json)
- [TaskLoom Agent Guide](../../AGENT-GUIDE.md)

## Support

For issues and questions:
- Check the [Persian Guide](./AVALAI-GUIDE-FA.md) for detailed troubleshooting
- Review the [example configuration](../examples/example-multi-model-config.json)
- Create an issue on GitHub

---

**Note**: AVALAI is a powerful option for accessing GPT models. Combined with Codex, Claude, and Ollama, you get the best of all worlds! 🚀

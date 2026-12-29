"""Git write credentials follow the authenticated operation across asyncio tasks."""
import base64
import os

from . import accounts, github_integration, gitlab_integration
from .git_flow import GitFlowError, GitLabConnectionToken, redact_auth


from .personal_credentials import UserSecrets, active, as_user


def required():
    return active() is not None or accounts.auth_configured()


def current():
    secrets = active()
    if not secrets:
        raise GitFlowError("Sign in to Taskloom before publishing Git changes.")
    return secrets


def github():
    token = github_integration.token_for(current())
    if not token:
        raise GitFlowError("Connect your personal GitHub token in My Git accounts.")
    return token


def gitlab(base):
    try:
        return GitLabConnectionToken(gitlab_integration.token_for(current(), base), base)
    except gitlab_integration.GitLabError:
        raise GitFlowError("Connect your personal token for this GitLab server in My Git accounts.") from None


def for_remote(url):
    """Match the actual destination, including GitLab installations with a path prefix."""
    if url.startswith("https://github.com/"):
        from .sdlc_git import parse_github_url
        try:
            parse_github_url(url)
        except RuntimeError as exc:
            raise GitFlowError("Invalid GitHub remote URL.") from exc
        return github()
    base = gitlab_integration.status(current())["url"]
    try:
        gitlab_integration.repository_url(url, base)
    except gitlab_integration.GitLabError:
        raise GitFlowError("Use an HTTPS remote matching your personal GitHub or GitLab account.") from None
    return gitlab(base)


async def origin_url(root, push=False):
    from .services import command
    flags = ["--push"] if push else []
    code, output = await command(["git", "remote", "get-url", *flags, "--all", "origin"], root)
    if code or len(output.strip().splitlines()) != 1:
        raise GitFlowError("Expected one origin URL for this Git operation.")
    return output.strip()


async def push(root, args, timeout=300, url=None):
    """Send only the actor's credential to the resolved push URL, outside argv and Git config."""
    from .services import command
    try:
        remote = url or await origin_url(root, push=True)
        token = for_remote(remote)
    except GitFlowError as exc:
        return 1, str(exc)
    basic = base64.b64encode(f"x-access-token:{token}".encode()).decode()
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never",
           "GIT_CONFIG_COUNT": "2", "GIT_CONFIG_KEY_0": "http.extraHeader", "GIT_CONFIG_VALUE_0": "",
           "GIT_CONFIG_KEY_1": f"http.{remote.rstrip('/')}/.extraHeader",
           "GIT_CONFIG_VALUE_1": f"Authorization: Basic {basic}"}
    argv = ["git", "-c", "credential.helper=", "-c", "http.followRedirects=false",
            "-c", "protocol.allow=never", "-c", "protocol.https.allow=always", "push", *args]
    code, output = await command(argv, root, timeout, env=env)
    return code, redact_auth(output, token)

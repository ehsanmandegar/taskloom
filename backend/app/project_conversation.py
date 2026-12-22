"""
Project creation conversation service.

Handles conversational requirements gathering with AI assistance.
"""

from __future__ import annotations

import json
import uuid
from pathlib import Path
from typing import Any

from .stage_catalog import StageCatalog, mentioned_custom_roles
from .project_creation_models import (
    ProjectConversation,
    ConversationRole,
    ConversationState,
    ProjectSpecification,
)
from .providers import provider_registry
from . import db


class ConversationError(Exception):
    """Error during conversation"""
    pass


class ConversationService:
    """Service for managing project creation conversations"""
    
    def __init__(self, storage_path: Path, *, catalog: StageCatalog | None = None):
        """Initialize conversation service
        
        Args:
            storage_path: Directory to store conversation state
        """
        self.catalog = catalog or StageCatalog(storage_path.parent / "stages.json")
        self.storage_path = storage_path
        self.storage_path.mkdir(parents=True, exist_ok=True)
    
    def create_conversation(self, initial_idea: str, language: str = "en", *, owner: str = "") -> ProjectConversation:
        """Create a new conversation
        
        Args:
            initial_idea: User's initial project idea
            language: Conversation language (en or fa)
        
        Returns:
            New conversation instance
        """
        session_id = str(uuid.uuid4())
        conversation = ProjectConversation(
            session_id=session_id,
            owner_user_id=owner,
            state=ConversationState.gathering_requirements,
        )
        
        # Initialize specification
        conversation.specification.language = language  # type: ignore
        
        # Add initial system message
        system_prompt = self._get_system_prompt(language)
        conversation.add_message(ConversationRole.system, system_prompt)
        
        # Add user's initial idea
        conversation.add_message(ConversationRole.user, initial_idea)
        
        # Save conversation
        self._save_conversation(conversation)
        
        return conversation
    
    def get_conversation(self, session_id: str) -> ProjectConversation:
        """Load conversation by session ID
        
        Args:
            session_id: Conversation session ID
        
        Returns:
            Conversation instance
        
        Raises:
            ConversationError: If conversation not found
        """
        if db.is_enabled():
            row = db.load_draft("project", session_id)
            if row is None:
                raise ConversationError("Conversation not found")
            return ProjectConversation.model_validate(row)
        path = self._conversation_path(session_id)
        if not path.exists():
            raise ConversationError(f"Conversation {session_id} not found")
        
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            return ProjectConversation(**data)
        except Exception as exc:
            raise ConversationError(f"Failed to load conversation: {exc}")
    
    def add_user_message(
        self,
        session_id: str,
        message: str,
        provider_id: str = "ollama",
        model_name: str = "",
    ) -> tuple[ProjectConversation, str]:
        """Add user message and get AI response
        
        Args:
            session_id: Conversation session ID
            message: User message
            provider_id: AI provider to use for response
            model_name: Model name (optional, uses provider default if empty)
        
        Returns:
            Tuple of (updated conversation, AI response)
        
        Raises:
            ConversationError: If conversation fails
        """
        conversation = self.get_conversation(session_id)
        
        # Add user message
        conversation.add_message(ConversationRole.user, message)
        
        # Generate AI response
        try:
            response = self._generate_ai_response(
                conversation,
                provider_id=provider_id,
                model_name=model_name,
            )
            
            # Add AI response
            conversation.add_message(ConversationRole.assistant, response)
            
            # Update specification based on conversation
            self._update_specification(conversation)
            
            # Save conversation
            self._save_conversation(conversation)
            
            return conversation, response
            
        except Exception as exc:
            raise ConversationError(f"Failed to generate AI response: {exc}")
    
    def update_specification(
        self,
        session_id: str,
        specification: ProjectSpecification,
    ) -> ProjectConversation:
        """Update conversation specification
        
        Args:
            session_id: Conversation session ID
            specification: Updated specification
        
        Returns:
            Updated conversation
        """
        conversation = self.get_conversation(session_id)
        conversation.specification = specification
        self._save_conversation(conversation)
        return conversation
    
    def advance_state(
        self,
        session_id: str,
        new_state: ConversationState,
    ) -> ProjectConversation:
        """Advance conversation to a new state
        
        Args:
            session_id: Conversation session ID
            new_state: New conversation state
        
        Returns:
            Updated conversation
        """
        conversation = self.get_conversation(session_id)
        conversation.state = new_state
        self._save_conversation(conversation)
        return conversation
    
    def _generate_ai_response(
        self,
        conversation: ProjectConversation,
        provider_id: str = "ollama",
        model_name: str = "",
    ) -> str:
        """Generate AI response based on conversation history
        
        Args:
            conversation: Current conversation
            provider_id: AI provider ID
            model_name: Model name
        
        Returns:
            AI response text
        """
        # Get provider
        provider = provider_registry.get_provider(provider_id)
        if not provider:
            raise ConversationError(f"Provider {provider_id} not found")
        
        # Build conversation context
        context = self._build_conversation_context(conversation)
        
        # For now, use a simple synchronous approach
        # TODO: Make this async for better performance
        import asyncio
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        
        try:
            # Execute agent
            result = loop.run_until_complete(
                provider.execute_agent(
                    stage="analysis",
                    prompt=context,
                    model_name=model_name or "qwen3.5:0.8b",
                    system_prompt=self._get_system_prompt(conversation.specification.language),
                    timeout_seconds=120,
                )
            )
            
            # Extract response from result
            if hasattr(result, "summary"):
                return result.summary
            elif hasattr(result, "response"):
                return result.response
            else:
                return str(result)
                
        finally:
            loop.close()
    
    def _build_conversation_context(self, conversation: ProjectConversation) -> str:
        """Build conversation context for AI
        
        Args:
            conversation: Current conversation
        
        Returns:
            Formatted conversation context
        """
        # Get last N messages (excluding system message)
        messages = [m for m in conversation.messages if m.role != ConversationRole.system]
        recent_messages = messages[-5:]  # Last 5 messages for context
        
        context_lines = []
        for msg in recent_messages:
            role_label = "User" if msg.role == ConversationRole.user else "Assistant"
            context_lines.append(f"{role_label}: {msg.content}")
        
        return "\n\n".join(context_lines)
    
    def _update_specification(self, conversation: ProjectConversation) -> None:
        """Extract and update specification from conversation
        
        Args:
            conversation: Conversation to extract from
        """
        # Simple extraction logic
        # TODO: Use AI to extract structured information
        
        last_messages = [m for m in conversation.messages[-3:] if m.role == ConversationRole.user]
        if not last_messages:
            return
        
        last_message = last_messages[-1].content.lower()
        
        # Extract stage mentions
        stage_keywords = {
            "analysis": ["analysis", "requirements", "تحلیل"],
            "backend": ["backend", "api", "server", "بک‌اند", "سرور"],
            "frontend": ["frontend", "ui", "interface", "فرانت‌اند", "رابط کاربری"],
            "qa": ["test", "qa", "quality", "تست", "کیفیت"],
            "backend_review": ["backend review", "backend code review", "ریویو بکند"],
            "frontend_review": ["frontend review", "frontend code review", "ریویو فرانت"],
        }
        
        definitions = self.catalog.active()
        conversation.specification.enabled_stages.extend(mentioned_custom_roles(definitions, last_message))
        for stage, keywords in stage_keywords.items():
            if any(keyword in last_message for keyword in keywords):
                if stage not in conversation.specification.enabled_stages:
                    conversation.specification.enabled_stages.append(stage)
        
        spec = conversation.specification
        spec.enabled_stages = [row["id"] for row in definitions if row["id"] in spec.enabled_stages]

        # Extract technology mentions
        tech_keywords = {
            "react": ["react"],
            "vue": ["vue"],
            "angular": ["angular"],
            "fastapi": ["fastapi"],
            "django": ["django"],
            "flask": ["flask"],
            "express": ["express"],
            "nestjs": ["nestjs", "nest"],
            "postgresql": ["postgres", "postgresql"],
            "mongodb": ["mongo", "mongodb"],
        }
        
        for tech_id, keywords in tech_keywords.items():
            if any(keyword in last_message for keyword in keywords):
                # Determine which stage this tech applies to
                from .technology_registry import find_technology
                tech = find_technology(tech_id)
                if tech and tech.compatible_stages:
                    stage = tech.compatible_stages[0]
                    if stage not in conversation.specification.stage_technologies:
                        conversation.specification.stage_technologies[stage] = []
                    if tech_id not in conversation.specification.stage_technologies[stage]:
                        conversation.specification.stage_technologies[stage].append(tech_id)
    
    def _get_system_prompt(self, language: str) -> str:
        """Get system prompt for conversation
        
        Args:
            language: Conversation language
        
        Returns:
            System prompt text
        """
        roles = "\n".join(f"- {row['id']} ({row['name']})" for row in self.catalog.active())
        if language == "fa":
            return f"""شما یک معمار نرم‌افزار هستید که به کاربران کمک می‌کنید پروژه‌های خود را طراحی کنند.

وظایف شما:
1. سؤالات مناسب برای درک نیازمندی‌ها بپرسید
2. معماری فنی پیشنهاد دهید
3. تکنولوژی‌های مناسب را پیشنهاد دهید
4. مراحل پروژه را مشخص کنید

مراحل موجود:
{roles}

پاسخ‌های خود را واضح و کوتاه نگه دارید. سؤالات خاص بپرسید تا نیازمندی‌ها روشن شوند."""
        else:
            return f"""You are a software architect helping users design their projects.

Your responsibilities:
1. Ask relevant questions to understand requirements
2. Suggest technical architecture
3. Recommend appropriate technologies
4. Identify necessary project stages

Available stages:
{roles}

Keep your responses clear and concise. Ask specific questions to clarify requirements."""
    
    def _conversation_path(self, session_id: str) -> Path:
        """Get file path for conversation
        
        Args:
            session_id: Conversation session ID
        
        Returns:
            Path to conversation file
        """
        return self.storage_path / f"{session_id}.json"
    
    def _save_conversation(self, conversation: ProjectConversation) -> None:
        """Save conversation to disk
        
        Args:
            conversation: Conversation to save
        """
        if db.is_enabled():
            db.save_draft("project", conversation.session_id, conversation.model_dump(mode="json"))
            return
        path = self._conversation_path(conversation.session_id)
        path.write_text(
            conversation.model_dump_json(indent=2),
            encoding="utf-8",
        )

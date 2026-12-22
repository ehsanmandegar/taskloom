"""
Technology registry for project creation.

Provides a catalog of technologies that can be selected for different stages.
"""

from .project_creation_models import Technology, TechnologyCategory, TechnologyRegistry


def create_default_registry() -> TechnologyRegistry:
    """Create the default technology registry"""
    
    technologies = [
        # Frontend Frameworks
        Technology(
            id="react",
            name="React",
            category=TechnologyCategory.frontend_framework,
            tags=["javascript", "typescript", "spa", "ui"],
            description="A JavaScript library for building user interfaces",
            compatible_stages=["frontend"],
            setup_commands={"windows": "npm install", "linux": "npm install", "mac": "npm install"},
            test_commands={"windows": "npm test", "linux": "npm test", "mac": "npm test"},
        ),
        Technology(
            id="vue",
            name="Vue.js",
            category=TechnologyCategory.frontend_framework,
            tags=["javascript", "typescript", "spa", "ui"],
            description="The Progressive JavaScript Framework",
            compatible_stages=["frontend"],
            setup_commands={"windows": "npm install", "linux": "npm install", "mac": "npm install"},
            test_commands={"windows": "npm test", "linux": "npm test", "mac": "npm test"},
        ),
        Technology(
            id="angular",
            name="Angular",
            category=TechnologyCategory.frontend_framework,
            tags=["typescript", "spa", "ui"],
            description="Platform for building mobile and desktop web applications",
            compatible_stages=["frontend"],
            setup_commands={"windows": "npm install", "linux": "npm install", "mac": "npm install"},
            test_commands={"windows": "npm test", "linux": "npm test", "mac": "npm test"},
        ),
        Technology(
            id="nextjs",
            name="Next.js",
            category=TechnologyCategory.frontend_framework,
            tags=["react", "ssr", "ssg", "typescript"],
            description="The React Framework for Production",
            compatible_stages=["frontend"],
            setup_commands={"windows": "npm install", "linux": "npm install", "mac": "npm install"},
            test_commands={"windows": "npm test", "linux": "npm test", "mac": "npm test"},
        ),
        Technology(
            id="svelte",
            name="Svelte",
            category=TechnologyCategory.frontend_framework,
            tags=["javascript", "compiler", "ui"],
            description="Cybernetically enhanced web apps",
            compatible_stages=["frontend"],
            setup_commands={"windows": "npm install", "linux": "npm install", "mac": "npm install"},
            test_commands={"windows": "npm test", "linux": "npm test", "mac": "npm test"},
        ),
        Technology(
            id="html-css-js",
            name="HTML/CSS/JavaScript",
            category=TechnologyCategory.frontend_framework,
            tags=["vanilla", "static", "simple"],
            description="Plain HTML, CSS, and JavaScript without frameworks",
            compatible_stages=["frontend"],
            setup_commands={},
            test_commands={},
        ),
        
        # Backend Frameworks - Python
        Technology(
            id="fastapi",
            name="FastAPI",
            category=TechnologyCategory.backend_framework,
            tags=["python", "async", "api", "rest"],
            description="Modern, fast web framework for building APIs with Python",
            compatible_stages=["backend"],
            setup_commands={"windows": "pip install -r requirements.txt", "linux": "pip install -r requirements.txt", "mac": "pip install -r requirements.txt"},
            test_commands={"windows": "pytest", "linux": "pytest", "mac": "pytest"},
        ),
        Technology(
            id="django",
            name="Django",
            category=TechnologyCategory.backend_framework,
            tags=["python", "orm", "admin", "full-stack"],
            description="High-level Python web framework",
            compatible_stages=["backend"],
            setup_commands={"windows": "pip install -r requirements.txt", "linux": "pip install -r requirements.txt", "mac": "pip install -r requirements.txt"},
            test_commands={"windows": "python manage.py test", "linux": "python manage.py test", "mac": "python manage.py test"},
        ),
        Technology(
            id="flask",
            name="Flask",
            category=TechnologyCategory.backend_framework,
            tags=["python", "micro", "api"],
            description="Lightweight WSGI web application framework",
            compatible_stages=["backend"],
            setup_commands={"windows": "pip install -r requirements.txt", "linux": "pip install -r requirements.txt", "mac": "pip install -r requirements.txt"},
            test_commands={"windows": "pytest", "linux": "pytest", "mac": "pytest"},
        ),
        
        # Backend Frameworks - Node.js
        Technology(
            id="express",
            name="Express.js",
            category=TechnologyCategory.backend_framework,
            tags=["nodejs", "javascript", "api", "minimal"],
            description="Fast, unopinionated, minimalist web framework for Node.js",
            compatible_stages=["backend"],
            setup_commands={"windows": "npm install", "linux": "npm install", "mac": "npm install"},
            test_commands={"windows": "npm test", "linux": "npm test", "mac": "npm test"},
        ),
        Technology(
            id="nestjs",
            name="NestJS",
            category=TechnologyCategory.backend_framework,
            tags=["nodejs", "typescript", "api", "enterprise"],
            description="Progressive Node.js framework for scalable server-side applications",
            compatible_stages=["backend"],
            setup_commands={"windows": "npm install", "linux": "npm install", "mac": "npm install"},
            test_commands={"windows": "npm test", "linux": "npm test", "mac": "npm test"},
        ),
        Technology(
            id="koa",
            name="Koa",
            category=TechnologyCategory.backend_framework,
            tags=["nodejs", "javascript", "api", "modern"],
            description="Expressive middleware for Node.js",
            compatible_stages=["backend"],
            setup_commands={"windows": "npm install", "linux": "npm install", "mac": "npm install"},
            test_commands={"windows": "npm test", "linux": "npm test", "mac": "npm test"},
        ),
        
        # Backend Frameworks - Other
        Technology(
            id="dotnet",
            name=".NET Core",
            category=TechnologyCategory.backend_framework,
            tags=["csharp", "api", "enterprise"],
            description="Free, cross-platform, open-source framework",
            compatible_stages=["backend"],
            setup_commands={"windows": "dotnet restore", "linux": "dotnet restore", "mac": "dotnet restore"},
            test_commands={"windows": "dotnet test", "linux": "dotnet test", "mac": "dotnet test"},
        ),
        Technology(
            id="spring-boot",
            name="Spring Boot",
            category=TechnologyCategory.backend_framework,
            tags=["java", "enterprise", "api"],
            description="Java-based framework for building production-ready applications",
            compatible_stages=["backend"],
            setup_commands={"windows": "mvn clean install", "linux": "mvn clean install", "mac": "mvn clean install"},
            test_commands={"windows": "mvn test", "linux": "mvn test", "mac": "mvn test"},
        ),
        
        # Databases
        Technology(
            id="postgresql",
            name="PostgreSQL",
            category=TechnologyCategory.database,
            tags=["sql", "relational", "acid"],
            description="Powerful, open source object-relational database",
            compatible_stages=["backend"],
        ),
        Technology(
            id="mysql",
            name="MySQL",
            category=TechnologyCategory.database,
            tags=["sql", "relational", "acid"],
            description="Popular open-source relational database",
            compatible_stages=["backend"],
        ),
        Technology(
            id="mongodb",
            name="MongoDB",
            category=TechnologyCategory.database,
            tags=["nosql", "document", "json"],
            description="Document-oriented NoSQL database",
            compatible_stages=["backend"],
        ),
        Technology(
            id="redis",
            name="Redis",
            category=TechnologyCategory.database,
            tags=["nosql", "cache", "key-value"],
            description="In-memory data structure store",
            compatible_stages=["backend"],
        ),
        Technology(
            id="sqlite",
            name="SQLite",
            category=TechnologyCategory.database,
            tags=["sql", "embedded", "serverless"],
            description="Self-contained, serverless SQL database",
            compatible_stages=["backend"],
        ),
        Technology(
            id="sqlserver",
            name="SQL Server",
            category=TechnologyCategory.database,
            tags=["sql", "microsoft", "enterprise"],
            description="Microsoft SQL Server relational database",
            compatible_stages=["backend"],
        ),
        
        # Testing Frameworks - Python
        Technology(
            id="pytest",
            name="pytest",
            category=TechnologyCategory.testing_framework,
            tags=["python", "unit", "integration"],
            description="Python testing framework",
            compatible_stages=["backend", "qa"],
            setup_commands={"windows": "pip install pytest", "linux": "pip install pytest", "mac": "pip install pytest"},
            test_commands={"windows": "pytest", "linux": "pytest", "mac": "pytest"},
        ),
        Technology(
            id="unittest",
            name="unittest",
            category=TechnologyCategory.testing_framework,
            tags=["python", "unit", "standard"],
            description="Python standard library testing framework",
            compatible_stages=["backend", "qa"],
        ),
        
        # Testing Frameworks - JavaScript
        Technology(
            id="jest",
            name="Jest",
            category=TechnologyCategory.testing_framework,
            tags=["javascript", "react", "unit"],
            description="Delightful JavaScript Testing Framework",
            compatible_stages=["frontend", "backend", "qa"],
            setup_commands={"windows": "npm install --save-dev jest", "linux": "npm install --save-dev jest", "mac": "npm install --save-dev jest"},
            test_commands={"windows": "npm test", "linux": "npm test", "mac": "npm test"},
        ),
        Technology(
            id="vitest",
            name="Vitest",
            category=TechnologyCategory.testing_framework,
            tags=["javascript", "typescript", "vite", "unit"],
            description="Blazing fast unit test framework powered by Vite",
            compatible_stages=["frontend", "qa"],
            setup_commands={"windows": "npm install --save-dev vitest", "linux": "npm install --save-dev vitest", "mac": "npm install --save-dev vitest"},
            test_commands={"windows": "npm test", "linux": "npm test", "mac": "npm test"},
        ),
        Technology(
            id="playwright",
            name="Playwright",
            category=TechnologyCategory.testing_framework,
            tags=["e2e", "browser", "automation"],
            description="Framework for Web Testing and Automation",
            compatible_stages=["qa"],
            setup_commands={"windows": "npm install --save-dev @playwright/test", "linux": "npm install --save-dev @playwright/test", "mac": "npm install --save-dev @playwright/test"},
            test_commands={"windows": "npx playwright test", "linux": "npx playwright test", "mac": "npx playwright test"},
        ),
        Technology(
            id="cypress",
            name="Cypress",
            category=TechnologyCategory.testing_framework,
            tags=["e2e", "browser", "javascript"],
            description="Fast, easy and reliable testing for anything that runs in a browser",
            compatible_stages=["qa"],
            setup_commands={"windows": "npm install --save-dev cypress", "linux": "npm install --save-dev cypress", "mac": "npm install --save-dev cypress"},
            test_commands={"windows": "npx cypress run", "linux": "npx cypress run", "mac": "npx cypress run"},
        ),
        
        # Workflow Automation
        Technology(
            id="n8n",
            name="n8n",
            category=TechnologyCategory.workflow_automation,
            tags=["automation", "workflow", "integration"],
            description="Fair-code licensed workflow automation tool",
            compatible_stages=["n8n"],
        ),
        
        # Languages
        Technology(
            id="python",
            name="Python",
            category=TechnologyCategory.language,
            tags=["backend", "scripting", "data"],
            description="Python programming language",
            compatible_stages=["backend", "qa"],
        ),
        Technology(
            id="typescript",
            name="TypeScript",
            category=TechnologyCategory.language,
            tags=["javascript", "typed", "frontend", "backend"],
            description="Typed superset of JavaScript",
            compatible_stages=["frontend", "backend"],
        ),
        Technology(
            id="javascript",
            name="JavaScript",
            category=TechnologyCategory.language,
            tags=["frontend", "backend", "scripting"],
            description="JavaScript programming language",
            compatible_stages=["frontend", "backend"],
        ),
    ]
    
    return TechnologyRegistry(technologies=technologies)


# Global registry instance
_registry: TechnologyRegistry | None = None


def get_registry() -> TechnologyRegistry:
    """Get the global technology registry"""
    global _registry
    if _registry is None:
        _registry = create_default_registry()
    return _registry


def find_technology(tech_id: str) -> Technology | None:
    """Find a technology by ID"""
    return get_registry().find_by_id(tech_id)


def get_technologies_for_stage(stage: str) -> list[Technology]:
    """Get technologies compatible with a stage"""
    return get_registry().filter_by_stage(stage)

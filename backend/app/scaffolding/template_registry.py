"""
Template registry for technology-specific scaffolding templates.
"""

from __future__ import annotations
from pathlib import Path
from typing import Dict, List, Any, Optional


class Template:
    """A scaffolding template for a technology"""
    
    def __init__(
        self,
        technology: str,
        stage: str,
        files: Dict[str, str],
        commands: Optional[List[str]] = None,
        dependencies: Optional[Dict[str, List[str]]] = None,
        metadata: Optional[Dict[str, Any]] = None
    ):
        """Initialize template
        
        Args:
            technology: Technology name (e.g., "react", "fastapi")
            stage: Stage name (e.g., "frontend", "backend")
            files: Dictionary of file paths to content templates
            commands: Optional list of setup commands
            dependencies: Optional dependencies (e.g., {"npm": ["react", "react-dom"]})
            metadata: Optional metadata
        """
        self.technology = technology
        self.stage = stage
        self.files = files
        self.commands = commands or []
        self.dependencies = dependencies or {}
        self.metadata = metadata or {}


class TemplateRegistry:
    """Registry of all scaffolding templates"""
    
    def __init__(self):
        self._templates: Dict[str, Template] = {}
        self._register_all_templates()
    
    def _register_all_templates(self):
        """Register all built-in templates"""
        self._register_react_template()
        self._register_vue_template()
        self._register_nextjs_template()
        self._register_fastapi_template()
        self._register_django_template()
        self._register_flask_template()
        self._register_express_template()
        self._register_nestjs_template()
        self._register_pytest_template()
        self._register_jest_template()
        self._register_playwright_template()
    
    def get_template(self, technology: str, stage: str) -> Optional[Template]:
        """Get template for technology and stage
        
        Args:
            technology: Technology name
            stage: Stage name
        
        Returns:
            Template if found, None otherwise
        """
        key = f"{technology}:{stage}"
        return self._templates.get(key)
    
    def register_template(self, template: Template):
        """Register a template
        
        Args:
            template: Template to register
        """
        key = f"{template.technology}:{template.stage}"
        self._templates[key] = template
    
    def list_templates(self, stage: Optional[str] = None) -> List[Template]:
        """List all templates, optionally filtered by stage
        
        Args:
            stage: Optional stage filter
        
        Returns:
            List of templates
        """
        if stage:
            return [t for t in self._templates.values() if t.stage == stage]
        return list(self._templates.values())
    
    # Template definitions
    
    def _register_react_template(self):
        """Register React template"""
        template = Template(
            technology="react",
            stage="frontend",
            files={
                "package.json": """{
  "name": "{{project_id}}-frontend",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "react-router-dom": "^6.20.0",
    "axios": "^1.6.0"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.2.0",
    "vite": "^5.0.0",
    "@types/react": "^18.2.0",
    "@types/react-dom": "^18.2.0"
  },
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  }
}""",
                "vite.config.js": """import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true
      }
    }
  }
})
""",
                "index.html": """<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>{{project_name}}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
""",
                "src/main.jsx": """import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
""",
                "src/App.jsx": """import React from 'react'
import './App.css'

function App() {
  return (
    <div className="App">
      <header className="App-header">
        <h1>Welcome to {{project_name}}</h1>
        <p>Your React application is ready!</p>
      </header>
    </div>
  )
}

export default App
""",
                "src/App.css": """.App {
  text-align: center;
}

.App-header {
  background-color: #282c34;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  font-size: calc(10px + 2vmin);
  color: white;
}
""",
                "src/index.css": """* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen',
    'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue',
    sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
""",
                ".gitignore": """# dependencies
node_modules
.pnp
.pnp.js

# testing
coverage

# production
dist
build

# misc
.DS_Store
.env.local
.env.development.local
.env.test.local
.env.production.local

npm-debug.log*
yarn-debug.log*
yarn-error.log*
""",
                "README.md": """# {{project_name}} Frontend

React application built with Vite.

## Setup

```bash
npm install
```

## Development

```bash
npm run dev
```

## Build

```bash
npm run build
```
"""
            },
            commands=["npm install"],
            dependencies={"npm": ["react", "react-dom", "react-router-dom", "axios", "vite"]},
            metadata={"package_manager": "npm", "dev_port": 3000}
        )
        self.register_template(template)
    
    def _register_vue_template(self):
        """Register Vue template"""
        template = Template(
            technology="vue",
            stage="frontend",
            files={
                "package.json": """{
  "name": "{{project_id}}-frontend",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "dependencies": {
    "vue": "^3.3.0",
    "vue-router": "^4.2.0",
    "axios": "^1.6.0"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^5.0.0",
    "vite": "^5.0.0"
  },
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  }
}""",
                "vite.config.js": """import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true
      }
    }
  }
})
""",
                "index.html": """<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>{{project_name}}</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
""",
                "src/main.js": """import { createApp } from 'vue'
import App from './App.vue'
import './style.css'

createApp(App).mount('#app')
""",
                "src/App.vue": """<template>
  <div id="app">
    <header>
      <h1>Welcome to {{project_name}}</h1>
      <p>Your Vue application is ready!</p>
    </header>
  </div>
</template>

<script>
export default {
  name: 'App'
}
</script>

<style scoped>
#app {
  text-align: center;
}

header {
  background-color: #42b983;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  font-size: calc(10px + 2vmin);
  color: white;
}
</style>
""",
                "src/style.css": """* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}
""",
                ".gitignore": """node_modules
dist
.DS_Store
*.log
""",
                "README.md": """# {{project_name}} Frontend

Vue 3 application built with Vite.

## Setup

```bash
npm install
```

## Development

```bash
npm run dev
```
"""
            },
            commands=["npm install"],
            dependencies={"npm": ["vue", "vue-router", "axios"]},
            metadata={"package_manager": "npm", "dev_port": 3000}
        )
        self.register_template(template)
    
    def _register_nextjs_template(self):
        """Register Next.js template"""
        template = Template(
            technology="nextjs",
            stage="frontend",
            files={
                "package.json": """{
  "name": "{{project_id}}-frontend",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start"
  },
  "dependencies": {
    "next": "^14.0.0",
    "react": "^18.2.0",
    "react-dom": "^18.2.0"
  },
  "devDependencies": {
    "@types/react": "^18.2.0",
    "@types/node": "^20.0.0"
  }
}""",
                "next.config.js": """/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
}

module.exports = nextConfig
""",
                "app/page.js": """export default function Home() {
  return (
    <main style={{ textAlign: 'center', padding: '50px' }}>
      <h1>Welcome to {{project_name}}</h1>
      <p>Your Next.js application is ready!</p>
    </main>
  )
}
""",
                "app/layout.js": """export const metadata = {
  title: '{{project_name}}',
  description: 'Next.js application',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
""",
                ".gitignore": """node_modules
.next
out
dist
*.log
.env*.local
""",
                "README.md": """# {{project_name}} Frontend

Next.js application.

## Setup

```bash
npm install
```

## Development

```bash
npm run dev
```
"""
            },
            commands=["npm install"],
            dependencies={"npm": ["next", "react", "react-dom"]},
            metadata={"package_manager": "npm", "dev_port": 3000}
        )
        self.register_template(template)
    
    def _register_fastapi_template(self):
        """Register FastAPI template"""
        template = Template(
            technology="fastapi",
            stage="backend",
            files={
                "requirements.txt": """fastapi==0.108.0
uvicorn[standard]==0.25.0
pydantic==2.5.0
pydantic-settings==2.1.0
python-multipart==0.0.6
python-jose[cryptography]==3.3.0
passlib[bcrypt]==1.7.4
""",
                "main.py": """from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="{{project_name}} API")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"message": "Welcome to {{project_name}} API"}

@app.get("/health")
def health_check():
    return {"status": "healthy"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
""",
                "config.py": """from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    app_name: str = "{{project_name}}"
    debug: bool = True
    api_version: str = "v1"
    
    class Config:
        env_file = ".env"

settings = Settings()
""",
                ".env.example": """APP_NAME={{project_name}}
DEBUG=True
API_VERSION=v1
""",
                ".gitignore": """__pycache__
*.pyc
.env
.venv
venv
*.log
.pytest_cache
""",
                "README.md": """# {{project_name}} Backend

FastAPI application.

## Setup

```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\\Scripts\\activate
pip install -r requirements.txt
```

## Development

```bash
uvicorn main:app --reload
```

API will be available at http://localhost:8000
API docs at http://localhost:8000/docs
"""
            },
            commands=[
                "python -m venv venv",
                "pip install -r requirements.txt"
            ],
            dependencies={"pip": ["fastapi", "uvicorn", "pydantic"]},
            metadata={"package_manager": "pip", "dev_port": 8000}
        )
        self.register_template(template)
    
    def _register_django_template(self):
        """Register Django template"""
        template = Template(
            technology="django",
            stage="backend",
            files={
                "requirements.txt": """Django==5.0.0
djangorestframework==3.14.0
django-cors-headers==4.3.0
python-decouple==3.8
""",
                "manage.py": """#!/usr/bin/env python
import os
import sys

if __name__ == "__main__":
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Are you sure it's installed?"
        ) from exc
    execute_from_command_line(sys.argv)
""",
                "config/__init__.py": "",
                "config/settings.py": """import os
from pathlib import Path
from decouple import config

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = config('SECRET_KEY', default='django-insecure-change-this-in-production')
DEBUG = config('DEBUG', default=True, cast=bool)
ALLOWED_HOSTS = config('ALLOWED_HOSTS', default='localhost,127.0.0.1', cast=lambda v: [s.strip() for s in v.split(',')])

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'corsheaders',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'db.sqlite3',
    }
}

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

CORS_ALLOWED_ORIGINS = [
    "http://localhost:3000",
]
""",
                "config/urls.py": """from django.contrib import admin
from django.urls import path
from django.http import JsonResponse

def health_check(request):
    return JsonResponse({"status": "healthy"})

def root(request):
    return JsonResponse({"message": "Welcome to {{project_name}} API"})

urlpatterns = [
    path('admin/', admin.site.urls),
    path('', root),
    path('health/', health_check),
]
""",
                "config/wsgi.py": """import os
from django.core.wsgi import get_wsgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
application = get_wsgi_application()
""",
                ".env.example": """SECRET_KEY=your-secret-key-here
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1
""",
                ".gitignore": """__pycache__
*.pyc
.env
db.sqlite3
*.log
.pytest_cache
venv
""",
                "README.md": """# {{project_name}} Backend

Django application with Django REST Framework.

## Setup

```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\\Scripts\\activate
pip install -r requirements.txt
python manage.py migrate
```

## Development

```bash
python manage.py runserver
```

API will be available at http://localhost:8000
"""
            },
            commands=[
                "python -m venv venv",
                "pip install -r requirements.txt",
                "python manage.py migrate"
            ],
            dependencies={"pip": ["Django", "djangorestframework", "django-cors-headers"]},
            metadata={"package_manager": "pip", "dev_port": 8000}
        )
        self.register_template(template)
    
    def _register_flask_template(self):
        """Register Flask template"""
        template = Template(
            technology="flask",
            stage="backend",
            files={
                "requirements.txt": """Flask==3.0.0
flask-cors==4.0.0
python-dotenv==1.0.0
""",
                "app.py": """from flask import Flask, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
import os

load_dotenv()

app = Flask(__name__)
CORS(app)

@app.route('/')
def root():
    return jsonify({"message": "Welcome to {{project_name}} API"})

@app.route('/health')
def health():
    return jsonify({"status": "healthy"})

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8000, debug=True)
""",
                ".env.example": """FLASK_APP=app.py
FLASK_ENV=development
""",
                ".gitignore": """__pycache__
*.pyc
.env
venv
*.log
""",
                "README.md": """# {{project_name}} Backend

Flask application.

## Setup

```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\\Scripts\\activate
pip install -r requirements.txt
```

## Development

```bash
python app.py
```

API will be available at http://localhost:8000
"""
            },
            commands=[
                "python -m venv venv",
                "pip install -r requirements.txt"
            ],
            dependencies={"pip": ["Flask", "flask-cors"]},
            metadata={"package_manager": "pip", "dev_port": 8000}
        )
        self.register_template(template)
    
    def _register_express_template(self):
        """Register Express template"""
        template = Template(
            technology="express",
            stage="backend",
            files={
                "package.json": """{
  "name": "{{project_id}}-backend",
  "version": "1.0.0",
  "type": "module",
  "main": "index.js",
  "scripts": {
    "dev": "node --watch index.js",
    "start": "node index.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "cors": "^2.8.5",
    "dotenv": "^16.3.1"
  }
}""",
                "index.js": """import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8000;

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.json({ message: 'Welcome to {{project_name}} API' });
});

app.get('/health', (req, res) => {
  res.json({ status: 'healthy' });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
""",
                ".env.example": """PORT=8000
NODE_ENV=development
""",
                ".gitignore": """node_modules
.env
*.log
""",
                "README.md": """# {{project_name}} Backend

Express.js application.

## Setup

```bash
npm install
```

## Development

```bash
npm run dev
```

API will be available at http://localhost:8000
"""
            },
            commands=["npm install"],
            dependencies={"npm": ["express", "cors", "dotenv"]},
            metadata={"package_manager": "npm", "dev_port": 8000}
        )
        self.register_template(template)
    
    def _register_nestjs_template(self):
        """Register NestJS template"""
        template = Template(
            technology="nestjs",
            stage="backend",
            files={
                "package.json": """{
  "name": "{{project_id}}-backend",
  "version": "0.0.1",
  "scripts": {
    "start": "nest start",
    "start:dev": "nest start --watch",
    "start:prod": "node dist/main"
  },
  "dependencies": {
    "@nestjs/common": "^10.0.0",
    "@nestjs/core": "^10.0.0",
    "@nestjs/platform-express": "^10.0.0",
    "reflect-metadata": "^0.1.13",
    "rxjs": "^7.8.1"
  },
  "devDependencies": {
    "@nestjs/cli": "^10.0.0",
    "@types/node": "^20.0.0",
    "typescript": "^5.0.0"
  }
}""",
                "nest-cli.json": """{
  "collection": "@nestjs/schematics",
  "sourceRoot": "src"
}""",
                "tsconfig.json": """{
  "compilerOptions": {
    "module": "commonjs",
    "declaration": true,
    "removeComments": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "allowSyntheticDefaultImports": true,
    "target": "ES2021",
    "sourceMap": true,
    "outDir": "./dist",
    "baseUrl": "./",
    "incremental": true,
    "skipLibCheck": true,
    "strictNullChecks": false,
    "noImplicitAny": false,
    "strictBindCallApply": false,
    "forceConsistentCasingInFileNames": false,
    "noFallthroughCasesInSwitch": false
  }
}""",
                "src/main.ts": """import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  await app.listen(8000);
  console.log('Application running on http://localhost:8000');
}
bootstrap();
""",
                "src/app.module.ts": """import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
""",
                "src/app.controller.ts": """import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): any {
    return { message: this.appService.getHello() };
  }

  @Get('health')
  getHealth(): any {
    return { status: 'healthy' };
  }
}
""",
                "src/app.service.ts": """import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return 'Welcome to {{project_name}} API';
  }
}
""",
                ".gitignore": """node_modules
dist
*.log
""",
                "README.md": """# {{project_name}} Backend

NestJS application.

## Setup

```bash
npm install
```

## Development

```bash
npm run start:dev
```

API will be available at http://localhost:8000
"""
            },
            commands=["npm install"],
            dependencies={"npm": ["@nestjs/common", "@nestjs/core", "@nestjs/platform-express"]},
            metadata={"package_manager": "npm", "dev_port": 8000}
        )
        self.register_template(template)
    
    def _register_pytest_template(self):
        """Register pytest template"""
        template = Template(
            technology="pytest",
            stage="testing",
            files={
                "requirements.txt": """pytest==7.4.0
pytest-cov==4.1.0
pytest-asyncio==0.21.0
""",
                "tests/__init__.py": "",
                "tests/test_example.py": """import pytest

def test_example():
    assert True

@pytest.mark.asyncio
async def test_async_example():
    assert True
""",
                "pytest.ini": """[pytest]
testpaths = tests
python_files = test_*.py
python_classes = Test*
python_functions = test_*
addopts = -v --cov=. --cov-report=html
""",
                ".gitignore": """.pytest_cache
htmlcov
.coverage
""",
                "README.md": """# {{project_name}} Testing

Pytest test suite.

## Setup

```bash
pip install -r requirements.txt
```

## Run Tests

```bash
pytest
```
"""
            },
            commands=["pip install -r requirements.txt"],
            dependencies={"pip": ["pytest", "pytest-cov"]},
            metadata={"package_manager": "pip"}
        )
        self.register_template(template)
    
    def _register_jest_template(self):
        """Register Jest template"""
        template = Template(
            technology="jest",
            stage="testing",
            files={
                "package.json": """{
  "name": "{{project_id}}-tests",
  "version": "1.0.0",
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage"
  },
  "devDependencies": {
    "jest": "^29.7.0",
    "@testing-library/react": "^14.1.0",
    "@testing-library/jest-dom": "^6.1.0"
  }
}""",
                "jest.config.js": """export default {
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/__tests__/**/*.js', '**/?(*.)+(spec|test).js'],
  collectCoverageFrom: ['src/**/*.{js,jsx}'],
  coverageDirectory: 'coverage',
};
""",
                "tests/example.test.js": """describe('Example Test', () => {
  test('should pass', () => {
    expect(true).toBe(true);
  });
});
""",
                ".gitignore": """node_modules
coverage
*.log
""",
                "README.md": """# {{project_name}} Testing

Jest test suite.

## Setup

```bash
npm install
```

## Run Tests

```bash
npm test
```
"""
            },
            commands=["npm install"],
            dependencies={"npm": ["jest"]},
            metadata={"package_manager": "npm"}
        )
        self.register_template(template)
    
    def _register_playwright_template(self):
        """Register Playwright template"""
        template = Template(
            technology="playwright",
            stage="testing",
            files={
                "package.json": """{
  "name": "{{project_id}}-e2e",
  "version": "1.0.0",
  "scripts": {
    "test": "playwright test",
    "test:ui": "playwright test --ui",
    "test:headed": "playwright test --headed"
  },
  "devDependencies": {
    "@playwright/test": "^1.40.0"
  }
}""",
                "playwright.config.js": """import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
});
""",
                "tests/example.spec.js": """import { test, expect } from '@playwright/test';

test('homepage has title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/{{project_name}}/);
});
""",
                ".gitignore": """node_modules
test-results
playwright-report
*.log
""",
                "README.md": """# {{project_name}} E2E Testing

Playwright end-to-end tests.

## Setup

```bash
npm install
npx playwright install
```

## Run Tests

```bash
npm test
```
"""
            },
            commands=["npm install", "npx playwright install"],
            dependencies={"npm": ["@playwright/test"]},
            metadata={"package_manager": "npm"}
        )
        self.register_template(template)

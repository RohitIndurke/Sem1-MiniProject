import re

# Canonical technical skills, frameworks, databases, cloud, AI/ML & tools
TECH_SKILLS_DB = {
    # Languages
    "python", "javascript", "typescript", "java", "c", "c++", "c#", "golang", "rust",
    "ruby", "php", "swift", "kotlin", "scala", "dart", "r", "matlab", "bash", "shell",
    "sql", "nosql", "html", "css", "sass",

    # Frontend
    "react", "next.js", "vue", "angular", "svelte", "redux", "zustand", "mobx",
    "tailwind css", "bootstrap", "shadcn/ui", "material-ui", "heroui", "webpack", "vite",
    "react query", "framer motion",

    # Backend & APIs
    "node.js", "express", "fastapi", "flask", "django", "spring", "spring boot",
    "asp.net", "laravel", "ruby on rails", "nestjs", "rest api", "graphql", "grpc",
    "microservices", "websockets", "trpc", "convex", "payload cms", "jwt", "oauth",
    "better auth", "authentication",

    # Databases & ORMs
    "mongodb", "postgresql", "mysql", "mariadb", "sqlite", "redis", "elasticsearch",
    "cassandra", "dynamodb", "supabase", "firebase", "turso", "prisma", "drizzle",

    # DevOps, Cloud & Tools
    "docker", "kubernetes", "aws", "azure", "gcp", "terraform", "ansible",
    "ci/cd", "jenkins", "github actions", "gitlab ci", "git", "github", "gitlab",
    "linux", "nginx", "apache", "vercel", "netlify", "postman", "figma",

    # Testing & QA
    "jest", "cypress", "playwright", "selenium", "pytest", "mocha", "unit testing",

    # AI, ML & Data
    "machine learning", "deep learning", "artificial intelligence", "nlp",
    "computer vision", "mediapipe", "opencv", "pandas", "numpy", "scikit-learn",
    "tensorflow", "pytorch", "keras", "llm", "rag", "langchain", "power bi", "tableau",
    "data analysis", "excel",
}

# Common professional/business skills for non-engineering JDs (Sales, HR, Ops, Finance)
DOMAIN_SKILLS_DB = {
    "sales", "b2b sales", "customer relationship management", "crm", "lead generation",
    "account management", "negotiation", "persuasiveness", "market research",
    "communication", "public speaking", "leadership", "team management",
    "project management", "agile", "scrum", "kanban", "product management",
    "ms office", "microsoft office", "microsoft excel", "word", "powerpoint",
    "customer service", "client relations", "strategic planning", "budgeting",
    "financial analysis", "accounting", "recruitment", "talent acquisition",
    "human resources", "payroll", "training", "onboarding", "digital marketing",
    "seo", "content marketing", "supply chain", "logistics", "problem solving",
    "adaptability", "time management", "presentation", "reporting",
}

ALL_SKILLS_DB = TECH_SKILLS_DB | DOMAIN_SKILLS_DB

# Map common variants/abbreviations to one canonical skill name
SKILL_ALIASES = {
    "react.js": "react",
    "reactjs": "react",
    "next.js": "next.js",
    "nextjs": "next.js",
    "vue.js": "vue",
    "vuejs": "vue",
    "node": "node.js",
    "nodejs": "node.js",
    "express.js": "express",
    "expressjs": "express",
    "tailwind": "tailwind css",
    "tailwindcss": "tailwind css",
    "shadcn": "shadcn/ui",
    "mui": "material-ui",
    "postgres": "postgresql",
    "mongo": "mongodb",
    "k8s": "kubernetes",
    "go": "golang",
    "html5": "html",
    "css3": "css",
    "scss": "sass",
    "rest": "rest api",
    "restful": "rest api",
    "restful api": "rest api",
    "oauth2": "oauth",
    "google cloud": "gcp",
    "ai": "artificial intelligence",
    "cv": "computer vision",
    "scikit learn": "scikit-learn",
    "sklearn": "scikit-learn",
    "libsql": "turso",
}

EXCLUDED_NOISE_WORDS = {
    "a", "about", "above", "accepted", "across", "after", "again", "against", "all",
    "also", "am", "an", "and", "any", "application", "applications", "apply", "are",
    "as", "at", "bachelor", "basic", "benefits", "best", "bonus", "both", "build",
    "building", "business", "career", "clean", "code", "collaborate", "company",
    "competitive", "computer", "contact", "contract", "control", "culture", "daily",
    "degree", "design", "develop", "developer", "development", "digital", "do",
    "does", "email", "employment", "engineer", "engineering", "ensure", "environment",
    "etc", "experience", "experienced", "first", "flexible", "focused", "for",
    "from", "full", "get", "good", "great", "grow", "have", "having", "help",
    "high", "hire", "hiring", "how", "i", "if", "in", "including", "into", "is",
    "it", "its", "job", "jobs", "join", "just", "key", "knowledge", "lead", "learn",
    "level", "like", "look", "looking", "manage", "management", "manager", "many",
    "must", "need", "new", "no", "not", "of", "on", "open", "opportunity", "or",
    "our", "out", "over", "people", "perform", "personal", "phone", "plus",
    "position", "preferred", "project", "projects", "provide", "quality", "real",
    "relevant", "remote", "required", "requirements", "responsibilities", "role",
    "roles", "same", "seeking", "self", "senior", "service", "services", "skills",
    "software", "solutions", "start", "strong", "such", "summary", "support",
    "system", "systems", "take", "tasks", "team", "teams", "tech", "technical",
    "test", "testing", "than", "that", "the", "their", "this", "time", "to",
    "tools", "under", "use", "used", "user", "using", "value", "view", "want",
    "was", "we", "well", "were", "what", "when", "where", "which", "while", "who",
    "will", "with", "work", "worked", "working", "works", "would", "year", "years",
    "you", "your",
}


def clean_text(text: str) -> str:
    """
    Sanitizes raw text: removes emails, URLs, phone numbers, and excess whitespace.
    """
    if not text:
        return ""

    text = re.sub(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b", " ", text)
    text = re.sub(r"https?://\S+|www\.\S+|\b[a-zA-Z0-9.-]+\.(com|org|net|io|edu|dev|app)/\S*", " ", text)
    text = re.sub(r"(\+?\d{1,3}[-.\s]?)?\(?\b[0-9]{3}\)?[-.\s]?[0-9]{3}[-.\s]?[0-9]{4}\b", " ", text)
    text = re.sub(r"[\r\t\xa0]", " ", text)
    text = re.sub(r"\n\s*\n+", "\n\n", text)
    text = re.sub(r"[ ]{2,}", " ", text)
    return text.strip()


def extract_keywords(text: str) -> set[str]:
    """
    Extracts canonical technical and domain skills from text.
    Only returns verified skills (never random prose words like 'accident' or 'through').
    """
    if not text:
        return set()

    cleaned = clean_text(text).lower()
    found_skills: set[str] = set()

    # Check canonical skills + aliases using safe non-alphanumeric boundaries
    # (supports c++, c#, next.js, tailwind css, shadcn/ui, etc.)
    candidates = list(ALL_SKILLS_DB) + list(SKILL_ALIASES.keys())
    for raw_skill in candidates:
        # Skip overly short single-letter terms like "c" or "r" unless isolated with punctuation/space
        if len(raw_skill) == 1:
            pattern = r"(?:^|[\s,;|(/])" + re.escape(raw_skill) + r"(?=$|[\s,;|)/])"
        else:
            pattern = r"(?<![a-z0-9])" + re.escape(raw_skill) + r"(?![a-z0-9])"

        if re.search(pattern, cleaned):
            canonical = SKILL_ALIASES.get(raw_skill, raw_skill)
            found_skills.add(canonical)

    return found_skills

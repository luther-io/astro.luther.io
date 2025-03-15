# CLAUDE.md - Agentic Coding Assistant Guide

## Build Commands
- `npm run dev` - Start local dev server at localhost:4321
- `npm start` - Alias for npm run dev
- `npm run build` - Run type check and build production site to ./dist/
- `npm run preview` - Preview build locally

## Code Style & Conventions
- **Framework**: Astro 5.5.2 with TypeScript 5.2.2
- **TypeScript**: Strict type checking, use explicit types for function args/returns
- **Imports**: Use absolute imports with path aliases (@components, @layouts, etc.)
- **Component Structure**: Components in src/components, pages in src/pages
- **Content**: MDX files for articles and projects in src/content/
- **Naming**: PascalCase for components, camelCase for variables/functions
- **CSS**: TailwindCSS for styling, follow existing patterns
- **Error Handling**: Use proper TypeScript null/undefined checks, provide fallbacks

## Formatting
- Prettier for code formatting
- ESLint with TypeScript and React recommended rules
- 2-space indentation, single quotes preferred
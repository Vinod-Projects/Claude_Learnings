# FeedbackHub frontend

React 19 + TypeScript (strict) + Vite 8, Tailwind v4, shadcn/ui, TanStack Query.

```bash
cp .env.example .env      # VITE_API_URL=http://localhost:8000
npm install
npm run dev               # http://localhost:5173
npm run lint && npm run type-check && npm test && npm run build
```

The binding conventions (API types, routes, shared components) are in `../PRPs/feedbackhub-contracts.md`.

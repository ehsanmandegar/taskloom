# Intro Website

A modern, responsive introductory website built with vanilla JavaScript, HTML5, and CSS3.

## Features

- 🎨 Clean and modern design
- 📱 Fully responsive layout
- ⚡ Fast loading with Vite
- 🎭 Smooth animations and transitions
- ♿ Accessibility compliant
- 📧 Contact form with validation

## Project Structure

```
intro-website/
├── index.html          # Main HTML file
├── src/
│   ├── style.css      # Styles
│   └── main.js        # JavaScript functionality
├── package.json       # Project dependencies
├── vite.config.js     # Vite configuration
└── README.md          # This file
```

## Getting Started

### Prerequisites

- Node.js (v18 or higher)
- npm or yarn

### Installation

1. Install dependencies:
```bash
npm install
```

2. Start the development server:
```bash
npm run dev
```

The site will open automatically at `http://localhost:3000`

### Build for Production

```bash
npm run build
```

The optimized files will be in the `dist` directory.

### Preview Production Build

```bash
npm run preview
```

## Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint
- `npm run format` - Format code with Prettier

## Sections

- **Home/Hero** - Eye-catching introduction
- **About** - Information about your company/service
- **Services** - Showcase of offerings
- **Contact** - Form for user inquiries

## Customization

1. Update content in `index.html`
2. Modify colors in `src/style.css` (CSS variables in `:root`)
3. Adjust functionality in `src/main.js`

## Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)

## License

MIT

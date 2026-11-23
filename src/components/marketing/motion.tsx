/**
 * Entrance animation in pure CSS: content is always rendered visible in the
 * HTML (good for SEO, no-JS and slow devices) and simply eases in on load.
 * Respects prefers-reduced-motion via the global rule in globals.css.
 */
export function FadeIn({ children, delay = 0, className, as: Tag = "div" }: { children: React.ReactNode; delay?: number; className?: string; y?: number; as?: "div" | "li" }) {
  return (
    <Tag className={`fade-up ${className ?? ""}`} style={{ animationDelay: `${Math.round(delay * 1000)}ms` }}>
      {children}
    </Tag>
  );
}

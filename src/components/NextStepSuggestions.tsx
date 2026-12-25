import { ArrowRight } from 'lucide-react';
import { Link, useInRouterContext } from 'react-router-dom';

export interface NextStepLink {
  to: string;
  label: string;
}

interface NextStepSuggestionsProps {
  links: NextStepLink[];
  centered?: boolean;
}

export function NextStepSuggestions({ links, centered = false }: NextStepSuggestionsProps) {
  const inRouter = useInRouterContext();
  if (links.length === 0) return null;

  return (
    <nav
      className={centered ? 'next-step-bar centered' : 'next-step-bar'}
      aria-label="Recommended next tools"
    >
      <span className="next-step-label">Next step:</span>
      {links.map((item) =>
        inRouter ? (
          <Link key={item.to} to={item.to} className="next-step-pill">
            <span>{item.label}</span>
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        ) : (
          <a key={item.to} href={item.to} className="next-step-pill">
            <span>{item.label}</span>
            <ArrowRight size={13} aria-hidden="true" />
          </a>
        ),
      )}
    </nav>
  );
}

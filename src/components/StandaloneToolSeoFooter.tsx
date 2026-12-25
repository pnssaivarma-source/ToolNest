import { TOOL_SEO_DATA } from '../seo/toolSeoData';
import { SeoHead } from './SeoHead';
import { ToolSeoContent } from './ToolSeoContent';

interface StandaloneToolSeoFooterProps {
  routePath: string;
  fallbackTitle: string;
  fallbackDescription: string;
}

export function StandaloneToolSeoFooter({
  routePath,
  fallbackTitle,
  fallbackDescription,
}: StandaloneToolSeoFooterProps) {
  const toolSeo = TOOL_SEO_DATA[routePath];
  return (
    <>
      <SeoHead
        title={toolSeo?.metaTitle ?? fallbackTitle}
        description={toolSeo?.metaDescription ?? fallbackDescription}
        canonicalPath={routePath}
        schemaName={toolSeo?.name}
      />
      {toolSeo && <ToolSeoContent article={toolSeo} />}
    </>
  );
}

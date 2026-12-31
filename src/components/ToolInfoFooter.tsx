import { Info, ShieldCheck } from 'lucide-react';
import type { ToolDefinition } from '../tools/types';

interface ToolInfoFooterProps {
  tool: ToolDefinition;
}

export function ToolInfoFooter({ tool }: ToolInfoFooterProps) {
  const instructions = tool.instructions ?? [
    'Provide your input or upload a supported file above.',
    'Review the live preview or output summary before downloading.',
  ];
  const privacy =
    tool.privacyNote ??
    'Files and inputs are processed locally in your browser. Nothing is uploaded to ToolSpear servers.';

  return (
    <aside className="tool-info-footer" aria-label="Tool guide and privacy details">
      <div className="tool-info-grid">
        <div className="tool-info-block">
          <div className="tool-info-heading">
            <Info size={15} aria-hidden="true" />
            <span>How to Use</span>
          </div>
          {tool.supportedFormats && (
            <div className="field-hint" style={{ marginBottom: '6px' }}>
              <strong>Supported formats:</strong> {tool.supportedFormats}
            </div>
          )}
          <ol className="tool-info-list">
            {instructions.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
        </div>

        <div className="tool-info-block">
          <div className="tool-info-heading">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>Privacy &amp; Security</span>
          </div>
          <p className="tool-info-text">{privacy}</p>
        </div>
      </div>
    </aside>
  );
}

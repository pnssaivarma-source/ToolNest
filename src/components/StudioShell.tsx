import type { ReactNode } from 'react';
import { getCanonicalToolPath } from '../seo/routeCatalog';
import type { ToolSeoArticle } from '../seo/seoTypes';
import type { StudioOperationMeta } from '../tools/types';
import { SeoHead } from './SeoHead';
import { StaggerItem } from './StaggerReveal';
import { ToolSeoContent } from './ToolSeoContent';

interface StudioShellProps {
  studioName: string;
  operations: StudioOperationMeta[];
  activeOp: StudioOperationMeta;
  onSelectOp: (opId: string) => void;
  seoArticle?: ToolSeoArticle;
  children: ReactNode;
}

export function StudioShell({
  studioName,
  operations,
  activeOp,
  onSelectOp,
  seoArticle,
  children,
}: StudioShellProps) {
  const groups = Array.from(new Set(operations.map((o) => o.group)));
  const opPath = getCanonicalToolPath(activeOp.studioId, activeOp.id);

  const isImageStudio = activeOp.studioId === 'image-studio';

  return (
    <div
      className={`studio-workspace ${isImageStudio ? 'image-studio-workspace' : ''}`}
      data-testid={`studio-${activeOp.studioId}`}
    >
      {seoArticle && (
        <SeoHead
          title={seoArticle.metaTitle}
          description={seoArticle.metaDescription}
          canonicalPath={opPath}
          schemaName={seoArticle.name}
        />
      )}
      <div className="studio-mobile-op-bar">
        <label className="field-label" htmlFor={`${activeOp.studioId}-mobile-op-select`}>
          {studioName} Operation ({operations.length})
        </label>
        <select
          id={`${activeOp.studioId}-mobile-op-select`}
          className="select-field"
          value={activeOp.id}
          onChange={(e) => onSelectOp(e.target.value)}
        >
          {groups.map((grp) => (
            <optgroup key={grp} label={grp}>
              {operations
                .filter((o) => o.group === grp)
                .map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </div>

      {!isImageStudio && (
        <div className="studio-op-banner">
          <div>
            <div className="studio-op-eyebrow">
              <span>{studioName}</span>
              <span>•</span>
              <span>{activeOp.group}</span>
            </div>
            <h1 className="studio-op-title" data-testid="studio-active-op-title">
              {activeOp.name}
            </h1>
            <p className="page-subtitle">{activeOp.shortDescription}</p>
          </div>
          {activeOp.supportedFormats && (
            <div className="studio-format-chip">Supported: {activeOp.supportedFormats}</div>
          )}
        </div>
      )}

      <div className="studio-op-body">
        <StaggerItem
          key={`${activeOp.studioId}:${activeOp.id}`}
          index={0}
          variant="panel"
          isCell={false}
        >
          {children}
        </StaggerItem>
      </div>

      {seoArticle && <ToolSeoContent article={seoArticle} />}
    </div>
  );
}

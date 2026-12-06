import CopilotIcon from '@primer/octicons-react/CopilotIcon';
import { Plug } from 'lucide-react';
import { providerBrandId } from '../../../../shared/provider-catalog';
import { providerBrandArt } from './providerBrandArt';
import './provider-brand.css';

/** 图标仅供视觉识别：无障碍名称由旁边的供应商文字提供，不重复播报装饰性图形。 */
export function ProviderBrandMark({ id, size = 24 }: { id?: string | null; size?: number }) {
  const brand = providerBrandId(id);
  const art = brand ? providerBrandArt.get(brand) : undefined;
  const mask = art?.mono ? `url("${art.url}")` : undefined;
  return (
    <span
      aria-hidden="true"
      className="provider-brand-mark"
      data-brand={brand}
      style={{ width: size, height: size }}
    >
      {brand === 'copilot' ? (
        <CopilotIcon size={size} />
      ) : mask ? (
        <i className="provider-mark-mono" style={{ maskImage: mask, WebkitMaskImage: mask }} />
      ) : art ? (
        <img alt="" src={art.url} draggable={false} />
      ) : (
        // 自定义连接没有可信品牌，Groq 也未授权在本界面使用图标，两者只显示中性标记。
        <Plug size={Math.round(size * 0.76)} strokeWidth={1.5} />
      )}
    </span>
  );
}

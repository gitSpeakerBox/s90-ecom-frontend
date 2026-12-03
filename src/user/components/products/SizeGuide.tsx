import { useEffect, useState } from 'react'
import type { Product } from '../../../shared/types/product'
import { KIDS_SIZE_CHART, MEN_SIZE_CHART, SHOE_SIZE_CHART, WOMEN_SIZE_CHART_COLUMNS, type JerseyChartKey, type SizeChart } from '../../data/sizeGuideCharts'
import { loadWomensSizeChart, useWomensSizeChart, womensRowCells } from '../../../shared/services/womensSizeChartService'

interface SizeGuideProps {
  product: Product
  language: string
  t: (key: string, options?: Record<string, unknown>) => string
  /** Extra class on the table (the modal adds its spacing). */
  tableClassName?: string
}

const JERSEY_TABS: JerseyChartKey[] = ['men', 'women', 'kids']

/**
 * Size guide reference charts (measurements only, see data/sizeGuideCharts).
 * Jerseys: Men's / Women's / Kids tabs, always all three, opening on the
 * jersey's size type. Shoes: the full EU 30–60 chart. The charts never depend
 * on the sizes or availability configured on the product.
 */
export function SizeGuide({ product, t, tableClassName = '' }: SizeGuideProps) {
  const isJersey = product.productType === 'jersey'
  const [tab, setTab] = useState<JerseyChartKey>(isJersey ? (product.sizeType ?? 'men') : 'men')
  // Women's rows are loaded from MongoDB each time the guide opens (Admin › Settings › Women's Size Chart).
  const womens = useWomensSizeChart()
  useEffect(() => {
    if (isJersey) void loadWomensSizeChart()
  }, [isJersey])
  const charts: Record<JerseyChartKey, SizeChart> = {
    men: MEN_SIZE_CHART,
    women: { columns: WOMEN_SIZE_CHART_COLUMNS, rows: womens.rows.map(womensRowCells) },
    kids: KIDS_SIZE_CHART,
  }
  const chart: SizeChart = isJersey ? charts[tab] : SHOE_SIZE_CHART

  return (
    <div className="size-guide">
      {isJersey && (
        <div className="size-guide-tabs" role="tablist" aria-label={t('productDetail.sizingGuide')}>
          {JERSEY_TABS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`size-guide-tab ${tab === key ? 'is-active' : ''}`}
              onClick={() => setTab(key)}
            >
              {t(`productDetail.sizeGuideTabs.${key}`)}
            </button>
          ))}
        </div>
      )}

      <div className="size-guide-table-wrap" role={isJersey ? 'tabpanel' : undefined}>
        <table className={`size-guide-table ${tableClassName}`.trim()}>
          <thead>
            <tr>
              {chart.columns.map((c) => (
                <th key={c}>{t(`productDetail.sizeChart.${c}`)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chart.rows.map((row) => (
              <tr key={row[0]}>
                {row.map((value, i) => (
                  <td key={i} className={i === 0 ? 'size-guide-label' : undefined}>
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="size-guide-note">{t('productDetail.sizeChart.disclaimer')}</p>
    </div>
  )
}

import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { CircleAlert, LoaderCircle, Plus, Ruler, Trash2 } from 'lucide-react'
import { Card } from '../components/Card'
import '../components/DataTable.css'
import { useAdminData } from '../context/AdminDataContext'
import { errorMessage } from '../../shared/api/client'
import { loadWomensSizeChart } from '../../shared/services/womensSizeChartService'
import { loadAdminWomensSizeChart, saveWomensSizeChart, validateWomensSizeChart, type WomensChartRow } from '../services/settingsAdminService'

const FIELDS: { key: keyof WomensChartRow; label: string; placeholder: string }[] = [
  { key: 'label', label: 'Label', placeholder: 'e.g. S' },
  { key: 'length', label: 'Length', placeholder: 'e.g. … cm' },
  { key: 'width', label: 'Width', placeholder: 'e.g. … cm' },
  { key: 'weight', label: 'Weight', placeholder: 'e.g. … kg' },
  { key: 'height', label: 'Height', placeholder: 'e.g. … cm' },
]

const emptyRow = (): WomensChartRow => ({ label: '', length: '', width: '', weight: '', height: '' })

/**
 * Admin › Settings › Women's Size Chart: the measurements customers see in the
 * Women's Size tab of the jersey size guide (same layout as the men's chart).
 * Saved to MongoDB (PUT /api/admin/settings/womens_size_chart). Nothing is
 * pre-filled: enter the values from your women's size chart.
 */
export function WomensSizeChartCard({ canEdit }: { canEdit: boolean }) {
  const { notify } = useAdminData()
  const [rows, setRows] = useState<WomensChartRow[] | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadAdminWomensSizeChart()
      .then((res) => {
        if (cancelled) return
        setRows(res.rows)
        setUpdatedAt(res.updatedAt)
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(errorMessage(err))
      })
    return () => {
      cancelled = true
    }
  }, [nonce])

  const change = (i: number, key: keyof WomensChartRow, value: string) => {
    setRows((prev) => prev && prev.map((r, idx) => (idx === i ? { ...r, [key]: value } : r)))
    setErrors({})
    setSaveError(null)
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!rows || saving) return
    const problems = validateWomensSizeChart(rows)
    setErrors(problems)
    if (Object.keys(problems).length) {
      setSaveError('Some rows need attention.')
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      const saved = await saveWomensSizeChart(rows)
      setRows(saved.rows)
      setUpdatedAt(saved.updatedAt)
      void loadWomensSizeChart()
      notify('Women’s size chart saved. The Women’s Size tab shows the new measurements.', 'success')
    } catch (err) {
      setSaveError(errorMessage(err))
      notify(`Could not save the women’s size chart: ${errorMessage(err)}`, 'error')
    } finally {
      setSaving(false)
    }
  }

  const disabled = !canEdit || saving

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      <Card
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Ruler size={18} aria-hidden="true" /> Women’s Size Chart
          </span>
        }
        subtitle="Measurements shown in the Women’s Size tab of the jersey size guide (same columns as the men’s chart). Enter the values from your women’s size chart."
        actions={
          canEdit ? (
            <button type="submit" className="adm-btn adm-btn--primary" disabled={!rows || saving} aria-busy={saving}>
              {saving ? (
                <>
                  <LoaderCircle size={15} className="adm-pf-spin" aria-hidden="true" /> Saving…
                </>
              ) : (
                'Save Women’s Chart'
              )}
            </button>
          ) : undefined
        }
      >
        {saveError && (
          <div className="adm-form-errors" role="alert" style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
            <CircleAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>{saveError}</span>
          </div>
        )}
        {loadError ? (
          <div className="adm-form-errors" role="alert">
            Could not load the women’s size chart: {loadError}{' '}
            <button type="button" className="adm-btn adm-btn--sm" onClick={() => setNonce((n) => n + 1)}>
              Retry
            </button>
          </div>
        ) : !rows ? (
          <p className="adm-hint">Loading…</p>
        ) : (
          <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            {!canEdit && <p className="adm-hint">Only administrators can change the women’s size chart.</p>}
            {rows.length === 0 ? (
              <p className="adm-hint">No sizes yet. Add a row for each size of your women’s chart.</p>
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <caption className="adm-sr-only">Women’s size chart</caption>
                  <thead>
                    <tr>
                      {FIELDS.map((f) => (
                        <th key={f.key}>{f.label}</th>
                      ))}
                      <th>
                        <span className="adm-sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr key={i}>
                        {FIELDS.map((f) => (
                          <td key={f.key}>
                            <input
                              className={`adm-input${f.key === 'label' ? ' adm-num' : ''}`}
                              style={{ minWidth: f.key === 'label' ? 70 : 110 }}
                              name={`women-${i}-${f.key}`}
                              aria-label={`${f.label}, row ${i + 1}`}
                              placeholder={f.placeholder}
                              maxLength={f.key === 'label' ? 10 : 40}
                              value={row[f.key]}
                              onChange={(e) => change(i, f.key, e.target.value)}
                              aria-invalid={f.key === 'label' && Boolean(errors[`rows.${i}.label`]) ? true : undefined}
                            />
                            {f.key === 'label' && errors[`rows.${i}.label`] && (
                              <span className="adm-field-error" role="alert">
                                {errors[`rows.${i}.label`]}
                              </span>
                            )}
                          </td>
                        ))}
                        <td>
                          <button
                            type="button"
                            className="adm-icon-btn"
                            aria-label={`Remove size ${row.label || i + 1}`}
                            onClick={() => setRows((prev) => prev && prev.filter((_, idx) => idx !== i))}
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div style={{ marginTop: 10 }}>
              <button type="button" className="adm-btn adm-btn--sm" disabled={rows.length >= 30} onClick={() => setRows((prev) => [...(prev ?? []), emptyRow()])}>
                <Plus size={14} aria-hidden="true" /> Add size
              </button>
            </div>
            {updatedAt && <p className="adm-hint" style={{ marginTop: 12 }}>Last saved {new Date(updatedAt).toLocaleString('en-GB')}.</p>}
          </fieldset>
        )}
      </Card>
    </form>
  )
}

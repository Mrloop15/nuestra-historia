import { DayPicker } from '@daypicker/react'
import { es } from '@daypicker/react/locale/es'
import { CalendarDays, ChevronDown, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import '@daypicker/react/style.css'

const firstYear = 1900
const lastYear = 9999
const firstMonth = new Date(firstYear, 0, 1)
const lastMonth = new Date(lastYear, 11, 1)
const dateLabel = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' })
const dayLabel = new Intl.DateTimeFormat('es-MX', { dateStyle: 'full' })
const monthLabel = new Intl.DateTimeFormat('es-MX', { month: 'long' })
const months = Array.from({ length: 12 }, (_, index) => monthLabel.format(new Date(2020, index, 1)))

function dateValue(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export default function DatePicker({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [month, setMonth] = useState(() => new Date())
  const [year, setYear] = useState(() => String(month.getFullYear()))
  const [open, setOpen] = useState(false)
  const savedDate = new Date(`${value}T12:00:00`)
  const selected = Number.isNaN(savedDate.getTime()) ? undefined : savedDate

  function changeMonth(date: Date) {
    setMonth(date)
    setYear(String(date.getFullYear()))
  }

  function showPicker() {
    const savedYear = selected?.getFullYear()
    changeMonth(savedYear !== undefined && savedYear >= firstYear && savedYear <= lastYear ? savedDate : new Date())
    dialog.current?.showModal()
    setOpen(true)
  }

  function choose(date?: Date) {
    onChange(date ? dateValue(date) : '')
    dialog.current?.close()
  }

  return <div className="editor-date-field">
    <span className="editor-date-label" id={`${id}-label`}>Fecha (opcional)</span>
    <button
      type="button"
      className="editor-date-trigger"
      aria-labelledby={`${id}-label ${id}-value`}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={`${id}-dialog`}
      onClick={showPicker}
    >
      <span className={`editor-date-value${selected ? '' : ' is-placeholder'}`} id={`${id}-value`}>
        {selected ? dateLabel.format(selected) : 'Elige una fecha'}
      </span>
      <span className="editor-date-icon" aria-hidden="true"><CalendarDays size={18} /></span>
    </button>

    <dialog
      id={`${id}-dialog`}
      className="editor-date-dialog"
      ref={dialog}
      aria-labelledby={`${id}-heading`}
      onClose={() => setOpen(false)}
      onClick={event => {
        if (event.target !== event.currentTarget) return
        const box = event.currentTarget.getBoundingClientRect()
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) {
          event.currentTarget.close()
        }
      }}
    >
      <header className="editor-date-header">
        <h2 id={`${id}-heading`}>Elige una fecha</h2>
        <button type="button" className="editor-icon-button editor-date-close" aria-label="Cerrar calendario" onClick={() => dialog.current?.close()}><X size={19} /></button>
      </header>

      <div className="editor-date-controls">
        <label>Mes
          <span className="editor-select">
            <select value={month.getMonth()} onChange={event => changeMonth(new Date(month.getFullYear(), Number(event.target.value), 1))}>
              {months.map((name, index) => <option key={name} value={index}>{name}</option>)}
            </select>
            <ChevronDown size={17} aria-hidden="true" />
          </span>
        </label>
        <label>Año
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={year}
            maxLength={4}
            onChange={event => {
              const text = event.target.value.replace(/\D/g, '').slice(0, 4)
              setYear(text)
              const number = Number(text)
              if (text.length === 4 && number >= firstYear && number <= lastYear) {
                changeMonth(new Date(number, month.getMonth(), 1))
              }
            }}
            onBlur={() => setYear(String(month.getFullYear()))}
            onKeyDown={event => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
          />
        </label>
      </div>

      {open && <div className="editor-date-calendar">
        <DayPicker
          mode="single"
          required
          lang="es-MX"
          locale={es}
          weekStartsOn={0}
          selected={selected}
          onSelect={choose}
          month={month}
          onMonthChange={changeMonth}
          startMonth={firstMonth}
          endMonth={lastMonth}
          navLayout="around"
          fixedWeeks
          labels={{
            labelPrevious: () => 'Mes anterior',
            labelNext: () => 'Mes siguiente',
            labelDayButton: (day, state) => `${dayLabel.format(day)}${state.today ? ', hoy' : ''}${state.selected ? ', seleccionado' : ''}`,
          }}
        />
      </div>}

      <div className="editor-date-footer">
        <button type="button" className="editor-button editor-button--plain" disabled={!value} onClick={() => choose()}>Quitar fecha</button>
        <button type="button" className="editor-button editor-button--outline" onClick={() => choose(new Date())}>Hoy</button>
      </div>
    </dialog>
  </div>
}

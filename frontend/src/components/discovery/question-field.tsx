'use client';

import { useId, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from 'lucide-react';
import { discoveryAnswerStatusLabels, type DiscoveryAnswer, type DiscoveryQuestion } from '@/lib/discovery/schema';
import './question-field.css';
import { QuestionVisualHelp } from './question-visual-help';

type Row = Record<string, string | number | boolean>;
export interface DiscoveryQuestionFieldProps {
  question: DiscoveryQuestion;
  answer?: DiscoveryAnswer;
  mode?: 'client' | 'admin';
  onChange: (answer: DiscoveryAnswer) => void;
  disabled?: boolean;
  invalid?: string;
  voice?: ReactNode;
  evidence?: ReactNode;
}

/** A single renderer for the pinned, versioned questionnaire in both experiences. */
export function DiscoveryQuestionField({ question: q, answer, mode = 'admin', onChange, disabled = false, invalid, voice, evidence }: DiscoveryQuestionFieldProps) {
  const generatedId = useId();
  const inputId = `discovery-${generatedId}`, titleId = `${inputId}-title`, helpId = `${inputId}-help`, errorId = `${inputId}-error`;
  const value = answer?.value ?? null;
  const currentStatus = answer?.status || 'pending';
  const statusOnEdit = currentStatus === 'pending' || currentStatus === 'not_applicable' || currentStatus === 'excluded' || currentStatus === 'future' ? (mode === 'client' ? 'confirmed' : 'proposed') : currentStatus;
  const emit = (next: DiscoveryAnswer['value'], status: DiscoveryAnswer['status'] = statusOnEdit) => onChange({ value: next, status, origin: mode === 'client' ? 'client' : 'administrator', evidence: answer?.evidence || [], updatedAt: new Date().toISOString() });
  const strings = Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  const rows: Row[] = Array.isArray(value) ? value.filter((item): item is Row => typeof item === 'object' && item !== null) : [];
  const common = { id: inputId, disabled, 'aria-labelledby': titleId, 'aria-describedby': `${helpId}${invalid ? ` ${errorId}` : ''}`, 'aria-invalid': invalid ? true as const : undefined };
  const scalar = typeof value === 'string' || typeof value === 'number' ? value : '';
  const changeList = (index: number, next: string) => emit(strings.map((item, offset) => offset === index ? next : item));
  const updateRow = (index: number, column: string, next: string | number | boolean) => emit(rows.map((row, offset) => offset === index ? { ...row, [column]: next } : row));
  let control: ReactNode;

  if (q.type === 'cards') {
    control = <div className="ds-selection-grid" role="group" aria-labelledby={titleId}>{q.options.map(option => <button className="ds-selection" type="button" key={option.value} disabled={disabled} aria-pressed={value === option.value} onClick={() => emit(option.value)}><strong>{value === option.value && <Check size={16} aria-hidden="true"/>} {option.label}</strong>{option.description && <small>{option.description}</small>}</button>)}</div>;
  } else if (q.type === 'radio' || q.type === 'toggle' || q.type === 'checkboxes' || q.type === 'multiselect') {
    const multiple = q.type === 'checkboxes' || q.type === 'multiselect';
    const options = q.type === 'toggle' ? [{ value: 'yes', label: 'Sí', description: '' }, { value: 'no', label: 'No', description: '' }] : q.options;
    control = <div className="ds-options" role="group" aria-labelledby={titleId}>{options.map(option => {
      const selected = q.type === 'toggle' ? value === (option.value === 'yes') : multiple ? strings.includes(option.value) : value === option.value;
      return <label className="ds-option" key={option.value}><input type={multiple ? 'checkbox' : 'radio'} name={inputId} checked={selected} disabled={disabled} onChange={() => emit(q.type === 'toggle' ? option.value === 'yes' : multiple ? selected ? strings.filter(item => item !== option.value) : [...strings, option.value] : option.value)}/><span>{option.label}{option.description && <small>{option.description}</small>}</span></label>;
    })}</div>;
  } else if (q.type === 'number' || q.type === 'money' || q.type === 'range') {
    // A numeric input allows an honest unanswered range, instead of silently selecting its midpoint.
    control = <div><input {...common} type="number" inputMode="decimal" value={typeof value === 'number' ? value : ''} min={q.validation.min} max={q.validation.max} step="any" onChange={event => emit(event.target.value === '' ? null : event.target.valueAsNumber)}/>{q.type === 'range' && <small className="ds-question-help">{q.validation.min !== undefined && `Mínimo: ${q.validation.min}. `}{q.validation.max !== undefined && `Máximo: ${q.validation.max}.`}</small>}</div>;
  } else if (q.type === 'list' || q.type === 'ordered') {
    control = <div>{strings.map((item, index) => <div className="ds-repeat-row" key={index}><input disabled={disabled} aria-label={`${q.title}, elemento ${index + 1}`} value={item} maxLength={2000} onChange={event => changeList(index, event.target.value)}/>{q.type === 'ordered' && <><button className="ds-button quiet" type="button" aria-label={`Subir elemento ${index + 1}`} disabled={disabled || index === 0} onClick={() => { const next = [...strings]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; emit(next); }}><ArrowUp size={16}/></button><button className="ds-button quiet" type="button" aria-label={`Bajar elemento ${index + 1}`} disabled={disabled || index === strings.length - 1} onClick={() => { const next = [...strings]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; emit(next); }}><ArrowDown size={16}/></button></>}<button className="ds-button quiet" type="button" aria-label={`Quitar elemento ${index + 1}`} disabled={disabled} onClick={() => emit(strings.filter((_, offset) => offset !== index))}><Trash2 size={16}/></button></div>)}<button className="ds-button quiet" type="button" disabled={disabled || strings.length >= 100} onClick={() => emit([...strings, ''])}><Plus size={16} aria-hidden="true"/>Añadir {q.type === 'ordered' ? 'etapa' : 'elemento'}</button></div>;
  } else if (q.type === 'table' || q.type === 'permissions' || q.type === 'repeatable') {
    const columns = q.columns.length ? q.columns : [{ id: 'name', label: 'Descripción', type: 'text' as const }];
    control = <div><div className="ds-table-wrap" tabIndex={0} role="region" aria-label={q.title}><table className="ds-table"><thead><tr>{columns.map(column => <th key={column.id} scope="col">{column.label}</th>)}<th scope="col">Acciones</th></tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{columns.map(column => <td key={column.id}>{column.type === 'boolean' ? <input type="checkbox" disabled={disabled} aria-label={`${column.label}, fila ${index + 1}`} checked={row[column.id] === true} onChange={event => updateRow(index, column.id, event.target.checked)}/> : <input disabled={disabled} aria-label={`${column.label}, fila ${index + 1}`} type={column.type === 'number' ? 'number' : 'text'} value={typeof row[column.id] === 'boolean' ? '' : String(row[column.id] ?? '')} onChange={event => updateRow(index, column.id, column.type === 'number' && event.target.value !== '' ? event.target.valueAsNumber : event.target.value)}/>}</td>)}<td><button className="ds-button quiet" type="button" aria-label={`Quitar fila ${index + 1}`} disabled={disabled} onClick={() => emit(rows.filter((_, offset) => offset !== index))}><Trash2 size={16}/></button></td></tr>)}</tbody></table></div><button className="ds-button quiet" type="button" disabled={disabled || rows.length >= 100} onClick={() => emit([...rows, Object.fromEntries(columns.map(column => [column.id, column.type === 'boolean' ? false : '']))])}><Plus size={16} aria-hidden="true"/>Añadir fila</button></div>;
  } else if (q.type === 'file') {
    control = <div><textarea {...common} rows={3} value={String(scalar)} maxLength={q.validation.maxLength || 8000} placeholder="Describe qué decisión respalda la evidencia o añade una referencia." onChange={event => emit(event.target.value)}/>{evidence || <p className="ds-question-help">Registra una referencia para revisarla durante la entrevista. Los archivos se adjuntan desde el espacio privado del equipo.</p>}</div>;
  } else if (q.type === 'textarea' || q.type === 'voice') {
    control = <><textarea {...common} rows={4} maxLength={q.validation.maxLength || 8000} value={String(scalar)} onChange={event => emit(event.target.value)}/>{voice}</>;
  } else {
    control = <><input {...common} type={q.type === 'date' ? 'date' : 'text'} value={scalar} maxLength={q.validation.maxLength || 8000} onChange={event => emit(event.target.value)}/>{q.type !== 'date' && voice}</>;
  }

  return <fieldset className="ds-question" data-question-id={q.id}><legend id={titleId}>{q.title}{q.required && <span aria-label="obligatoria"> *</span>}</legend><p className="ds-question-description" id={helpId}>{q.description || 'Registra la respuesta o déjala pendiente para retomarla.'}</p>{control}{mode === 'admin' ? <QuestionVisualHelp question={q} answer={answer} disabled={disabled} onApply={onChange}/> : (q.help || q.examples.length > 0) && <details className="ds-question-help"><summary>Ayuda y ejemplos</summary>{q.help && <p>{q.help}</p>}{q.examples.length > 0 && <ul>{q.examples.map(example => <li key={example}>{example}</li>)}</ul>}</details>}{invalid && <p id={errorId} className="ds-question-error" role="alert">{invalid}</p>}<div className="ds-question-status"><label htmlFor={`${inputId}-status`}>{mode === 'admin' ? 'Origen de la decisión' : 'Tu respuesta'}</label><select id={`${inputId}-status`} value={currentStatus} disabled={disabled} onChange={event => emit(value, event.target.value as DiscoveryAnswer['status'])}>{Object.entries(discoveryAnswerStatusLabels).filter(([key]) => mode === 'admin' || ['confirmed','pending','not_applicable','excluded','future'].includes(key)).map(([key,label]) => <option value={key} key={key}>{mode === 'client' && key === 'confirmed' ? 'Tengo claro lo que necesito' : label}</option>)}</select></div></fieldset>;
}




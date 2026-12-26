'use client';
import {
  Send,
  ArrowUpRight,
  X,
  Orbit,
  Layers,
  Hexagon,
  Boxes,
  Asterisk,
  Triangle,
  Feather,
  Command,
  Shapes,
  Aperture,
  Sun,
  Origami,
  Compass,
  AudioLines,
} from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import Link from 'next/link';
export { Button } from './button';
export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="AutoApply AI home">
      <i>
        <Send size={21} strokeWidth={2.4} />
      </i>
      <span>
        AutoApply <b>AI</b>
      </span>
    </Link>
  );
}
const marks = [
  Orbit,
  Layers,
  Hexagon,
  Boxes,
  Asterisk,
  Triangle,
  Feather,
  Command,
  Shapes,
  Aperture,
  Sun,
  Origami,
  Compass,
  AudioLines,
  ArrowUpRight,
];
const colors = [
  '#5346e5',
  '#131f35',
  '#db5534',
  '#1471d3',
  '#069575',
  '#c13d69',
  '#5359bf',
  '#15688d',
  '#a849b5',
  '#3556ad',
  '#be660f',
];
export function Mark({ company }: { company: string }) {
  const n = ['Orbitly', 'Forma Labs', 'Stacklane', 'Northgrid', 'Cloudmint'].indexOf(company);
  const i = n < 0 ? Array.from(company).reduce((a, k) => a + k.charCodeAt(0), 0) : n;
  const Icon = marks[i % marks.length];
  return (
    <span className="mark" style={{ background: colors[i % colors.length] }}>
      <Icon size={22} strokeWidth={2.3} />
    </span>
  );
}
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content aria-describedby={undefined} className={'modal ' + (wide ? 'wide' : '')}>
          <div className="row between">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon ghost" aria-label="Close">
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Badge({ value }: { value: string }) {
  const color = /Interview|Review|Analyz/.test(value)
    ? 'violet'
    : /Submitted|Offer|Active/.test(value)
      ? 'green'
      : /Failed|Rejected/.test(value)
        ? 'red'
        : 'amber';
  return (
    <span className={'pill ' + color}>
      <i />
      {value}
    </span>
  );
}
export function Match({ score }: { score?: number | null }) {
  return score == null ? (
    <span className="muted">Unscored</span>
  ) : (
    <span className={'match ' + (score >= 75 ? 'green' : score >= 60 ? 'violet' : 'amber')}>
      <span style={{ background: 'conic-gradient(currentColor ' + score + '%, transparent 0)' }} />
      {score}%<span className="match-word"> match</span>
    </span>
  );
}
export function Field({
  name,
  value,
  onChange,
  options,
  area = false,
  type = 'text',
  placeholder,
  required = false,
}: {
  name: string;
  value?: string;
  onChange: (s: string) => void;
  options?: string[];
  area?: boolean;
  type?: string;
  placeholder?: string;
  required?: boolean;
}) {
  const props = {
    value: value || '',
    required,
    placeholder,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      onChange(e.target.value),
  };
  return (
    <label className={'field ' + (area ? 'span' : '')}>
      {name}
      {options ? (
        <select aria-label={name} {...props}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : area ? (
        <textarea rows={4} {...props} />
      ) : (
        <input type={type} {...props} />
      )}
    </label>
  );
}

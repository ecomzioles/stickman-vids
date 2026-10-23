import { ActionButton, IdeaForm } from '@/components/Client';
import { addIdea, removeIdea } from '@/app/actions';
import { loadAll } from '@/lib/db';
import { ideas } from '@/lib/model';
import { relative } from '@/lib/time';

export default async function Ideas() {
  const { data, fetchedAt: now } = await loadAll();
  const list = ideas(data);
  const open = list.filter((i) => i.status !== 'used');
  const used = list.filter((i) => i.status === 'used');
  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Story ideas</h1>
        <p className="muted">Write a setting, a rule or a twist you want to see. When the studio makes its next two-part story it starts from your newest idea.</p>
      </div>
      <section className="card stack">
        <IdeaForm action={addIdea} />
      </section>
      <section className="card">
        <div className="card-head"><h2>Waiting</h2><span className="muted">{open.length}</span></div>
        {open.length === 0 ? <p className="muted">No ideas yet. The studio picks its own until you add one.</p> : (
          <ul className="list">
            {open.map((i, k) => (
              <li key={i.id} className="list-row">
                <div><p>{i.text}</p><p className="muted small">{k === 0 ? 'Next up · ' : ''}added {relative(i.createdAt, now)}</p></div>
                <ActionButton action={removeIdea} args={[i.id]} tone="quiet" confirm="Remove this idea?">Remove</ActionButton>
              </li>
            ))}
          </ul>
        )}
      </section>
      {used.length > 0 && (
        <section className="card">
          <div className="card-head"><h2>Already used</h2></div>
          <ul className="list">{used.map((i) => <li key={i.id} className="list-row"><div><p className="muted">{i.text}</p>{i.usedBy && <p className="muted small">Became {i.usedBy}</p>}</div></li>)}</ul>
        </section>
      )}
    </div>
  );
}

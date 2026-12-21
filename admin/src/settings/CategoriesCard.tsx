import { type FormEvent, useState } from 'react';

import { CATEGORY_GROUPS, categoriesFrom, enabledCategories, ownedNote } from '@/profile/categoryRules';
import { existingCategory, NAME_MAX, NAME_MIN, RESULT_WORDS, STATUS_WORDS } from '@/profile/requests/rules';
import { CATEGORY_INFO } from '@/wardrobe/categories';
import { CATEGORIES, type Category } from '@/wardrobe/types';

import { fetchMyRequests, requestCategory } from '../cloud/requests';
import { useEnabledCategories, useOwnedCounts, useProfile } from '../profile';
import { Switch } from '../ui/Switch';
import { useLoad } from '../useLoad';

/** Which kinds of clothes can be added, and asking for one that is missing. */
export function CategoriesCard() {
  const { change } = useProfile();
  const enabled = useEnabledCategories();
  const owned = useOwnedCounts();
  const [failed, setFailed] = useState(false);

  const toggle = (category: Category, on: boolean) => {
    setFailed(false);
    change(({ categories }) => {
      const now = enabledCategories(categoriesFrom(categories), owned.keys()).filter((other) => other !== category);
      // Ones that only a newer app knows stay on.
      const unknown = Array.isArray(categories) ? categories.filter((value) => !CATEGORIES.includes(value)) : [];
      return { categories: [...CATEGORIES.filter((other) => now.includes(other) || (on && other === category)), ...unknown] };
    }).catch(() => setFailed(true));
  };

  return (
    <section className="card stack-s">
      <h2 className="title-s">Categories</h2>
      <p className="muted small">The kinds of clothes you add. Switching one off keeps the clothes you have in it.</p>
      {failed && <p className="error small" role="alert">That was not saved. Check your connection and try again.</p>}
      <div className="category-groups">
        {CATEGORY_GROUPS.map(({ title, slots }) => (
          <div key={title}>
            <h3 className="label">{title}</h3>
            {CATEGORIES.filter((category) => slots.includes(CATEGORY_INFO[category].slot)).map((category) => {
              const on = enabled.includes(category);
              return (
                <Switch key={category} label={CATEGORY_INFO[category].label} note={ownedNote(owned.get(category) ?? 0, on)} on={on}
                  onChange={(next) => toggle(category, next)} />
              );
            })}
          </div>
        ))}
      </div>
      <SuggestCategory />
    </section>
  );
}

function SuggestCategory() {
  const { data: mine, reload } = useLoad(fetchMyRequests);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; problem: boolean } | null>(null);
  const name = typed.trim();
  const already = existingCategory(name);
  const tooShort = name.length < NAME_MIN;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || tooShort || already) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await requestCategory(name);
      if (result === 'sent') {
        setTyped('');
        setMessage({ text: `Thanks! “${name}” is on its way.`, problem: false });
        reload();
      } else setMessage({ text: RESULT_WORDS[result], problem: true });
    } catch {
      setMessage({ text: 'That didn’t send. Try again in a moment.', problem: true });
    }
    setBusy(false);
  };
  const shown = already ? { text: `${already} is here already. Switch it on above.`, problem: false } : message;

  return (
    <form className="stack-s suggest" onSubmit={submit}>
      <h3 className="title-s">Missing something?</h3>
      <span className="input-row">
        <input aria-label="Category to suggest" placeholder="Suggest a category" value={typed} maxLength={NAME_MAX}
          onChange={(event) => { setTyped(event.target.value); setMessage(null); }} />
        <button className="button small-button" disabled={busy || tooShort || !!already}>{busy ? 'Sending…' : 'Send'}</button>
      </span>
      {shown && <p className={shown.problem ? 'error small' : 'small muted'} role={shown.problem ? 'alert' : 'status'}>{shown.text}</p>}
      {mine?.map((request) => (
        <div key={request.id} className="card-head suggest-row">
          <span>{request.name}</span><span className={`pill ${request.status}`}>{STATUS_WORDS[request.status]}</span>
        </div>
      ))}
    </form>
  );
}

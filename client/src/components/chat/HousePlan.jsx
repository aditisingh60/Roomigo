import React, { useEffect, useState } from 'react';
import { useChat } from '../../context/ChatContext';
import Button from '../common/Button';

export default function HousePlan({ conversation }) {
  const { getShortlist, createShortlist, updateShortlist, confirmMoveIn } = useChat();
  const [shortlist, setShortlist] = useState(null);
  const [viewingAt, setViewingAt] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getShortlist(conversation.id).then((result) => { if (active) setShortlist(result.shortlist); }).catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [conversation.id]);
  const create = async () => { setBusy(true); setError(''); try { const result = await createShortlist(conversation.id); setShortlist(result.shortlist); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const propose = async () => { setBusy(true); setError(''); try { const result = await updateShortlist(shortlist.id || shortlist._id, { viewingAt: new Date(viewingAt).toISOString() }); setShortlist(result.shortlist); setNotice('Viewing time proposed to your group.'); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const split = async () => { setBusy(true); setError(''); try { const rent = Number(conversation.listing?.rent); const members = conversation.members || []; if (!rent || !members.length) throw new Error('Listing rent is unavailable.'); const each = Math.floor((rent / members.length) * 100) / 100; const splits = members.map((member, index) => ({ userId: member.id, amount: index === members.length - 1 ? Math.round((rent - each * (members.length - 1)) * 100) / 100 : each })); const result = await updateShortlist(shortlist.id || shortlist._id, { rentSplits: splits }); setShortlist(result.shortlist); setNotice('Rent split saved.'); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const confirm = async () => { setBusy(true); setError(''); try { const result = await confirmMoveIn(shortlist.id || shortlist._id); setShortlist(result.shortlist); setNotice(result.allConfirmed ? 'Everyone confirmed. The listing is now marked taken.' : 'Your confirmation is saved. Waiting for the rest of the group.'); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  return <section className="border-b border-[#556852]/15 bg-[#EBF1EA]/60 px-4 py-3 text-xs text-[#374435]">
    {!shortlist ? <div className="flex items-center justify-between gap-3"><span>Planning {conversation.listing?.title || 'this home'} together?</span><Button size="sm" disabled={busy} onClick={create}>Create shared plan</Button></div> : <div className="space-y-2"><div className="flex flex-wrap items-center gap-2"><label>Viewing <input type="datetime-local" value={viewingAt} onChange={(e) => setViewingAt(e.target.value)} className="rounded border bg-white p-1.5"/></label><Button size="sm" disabled={busy || !viewingAt} onClick={propose}>Propose</Button><Button size="sm" disabled={busy} onClick={split}>Split rent evenly</Button><Button size="sm" disabled={busy || shortlist.status === 'moving_in'} onClick={confirm}>{shortlist.status === 'moving_in' ? 'Move-in confirmed' : 'We’re moving in'}</Button></div>{shortlist.viewings?.length > 0 && <p>Proposed viewing: {new Date(shortlist.viewings.at(-1).scheduledAt).toLocaleString()}</p>}{shortlist.rentSplits?.length > 0 && <p>Rent split: {shortlist.rentSplits.map((item) => `${conversation.members.find((member) => member.id === String(item.user))?.name || 'Roommate'} ${conversation.listing?.currency || ''} ${item.amount}`).join(' · ')}</p>}{notice && <p role="status">{notice}</p>}</div>}
    {error && <p role="alert" className="text-rose-700">{error}</p>}
  </section>;
}

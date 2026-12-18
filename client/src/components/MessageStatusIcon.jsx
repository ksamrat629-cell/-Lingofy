import { AlertCircle, Check, CheckCheck, Clock } from 'lucide-react';

export function MessageStatusIcon({ status }) {
  if (status === 'sending') {
    return <Clock className="h-3.5 w-3.5 text-indigo-200/70" title="Sending" />;
  }
  if (status === 'failed') {
    return <AlertCircle className="h-3.5 w-3.5 text-rose-400" title="Failed to send" />;
  }
  if (status === 'read') {
    return <CheckCheck className="h-3.5 w-3.5 text-sky-300" title="Read" />;
  }
  if (status === 'delivered') {
    return <CheckCheck className="h-3.5 w-3.5 text-indigo-200/80" title="Delivered" />;
  }
  return <Check className="h-3.5 w-3.5 text-indigo-200/80" title="Sent" />;
}

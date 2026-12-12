import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  Clock,
  Facebook,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Send,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildWhatsAppUrl,
  FIELD_LIMITS,
  generateDocId,
  sanitizeString,
} from '../lib/validation';

export const ContactPage: React.FC = () => {
  const { settings } = useStore();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const whatsappUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    "Hello Auntie's Secret! I have an inquiry."
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanName = sanitizeString(name, FIELD_LIMITS.customerNameMax);
    const cleanMessage = sanitizeString(message, FIELD_LIMITS.messageMax);

    if (!cleanName || cleanMessage.length < 5) {
      setErrorMsg('Please enter your name and a brief message (at least 5 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const msgId = generateDocId('msg');
      await setDoc(doc(db, 'contactMessages', msgId), {
        name: cleanName,
        phone: sanitizeString(phone, FIELD_LIMITS.customerPhoneMax),
        email: sanitizeString(email, 200),
        subject: sanitizeString(subject, 160),
        message: cleanMessage,
        status: 'new',
        createdAt: serverTimestamp(),
      }).catch((err) =>
        handleFirestoreError(err, OperationType.CREATE, `contactMessages/${msgId}`)
      );
      setSubmitted(true);
      setName('');
      setPhone('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <section className="bg-[#06451E] text-white border-b border-[#F5B916]/30">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F5B916]">
              Get in Touch
            </p>
            <h1 className="mt-2 font-display text-4xl font-bold text-white">
              Contact Auntie&apos;s Secret
            </h1>
            <p className="mt-3 text-base text-[#FFF5D6]/90 leading-relaxed">
              Auntie&apos;s Secret – Traditional Gourmet Foods. Reach us directly on WhatsApp for quick orders, catering inquiries, or wholesale pantry requests.
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl bg-[#06451E] text-white p-7 space-y-4 border border-[#F5B916]/30 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#F5B916]">
                Primary Ordering Line
              </p>
              <h2 className="font-display text-2xl font-bold">WhatsApp Direct</h2>
              <p className="font-mono-tabular text-lg font-semibold text-[#FFF5D6]">
                {settings.whatsappNumber || '+1 (868) 773-2738'}
              </p>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F5B916] px-5 py-3 text-sm font-bold text-[#06451E] hover:bg-[#D99A08] transition-colors w-full"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>Message on WhatsApp</span>
              </a>
            </div>

            <div className="rounded-2xl bg-white border border-[#06451E]/15 p-7 space-y-5">
              {settings.locationText && (
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-[#8A5A00] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#06451E]">
                      Location
                    </h3>
                    <p className="mt-1 text-sm text-[#173B20]/85">{settings.locationText}</p>
                  </div>
                </div>
              )}

              {settings.openingHours && (
                <div className="flex items-start gap-3">
                  <Clock className="w-5 h-5 text-[#8A5A00] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#06451E]">
                      Opening Hours
                    </h3>
                    <p className="mt-1 text-sm text-[#173B20]/85 whitespace-pre-line">
                      {settings.openingHours}
                    </p>
                  </div>
                </div>
              )}

              {settings.contactEmail && (
                <div className="flex items-start gap-3">
                  <Mail className="w-5 h-5 text-[#8A5A00] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#06451E]">
                      Email
                    </h3>
                    <a
                      href={`mailto:${settings.contactEmail}`}
                      className="mt-1 block text-sm text-[#06451E] hover:underline"
                    >
                      {settings.contactEmail}
                    </a>
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#06451E] mb-3">
                  Social &amp; Messaging
                </h3>
                <div className="flex items-center gap-3 flex-wrap">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="WhatsApp"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#06451E]/20 px-3.5 py-2 text-xs font-semibold text-[#06451E] hover:bg-[#FFF5D6]"
                  >
                    <MessageCircle className="w-4 h-4 text-[#06451E]" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>
                  {settings.facebookUrl && (
                    <a
                      href={settings.facebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Facebook"
                      className="inline-flex items-center gap-2 rounded-lg border border-[#06451E]/20 px-3.5 py-2 text-xs font-semibold text-[#06451E] hover:bg-[#FFF5D6]"
                    >
                      <Facebook className="w-4 h-4" aria-hidden="true" />
                      <span>Facebook</span>
                    </a>
                  )}
                  {settings.instagramUrl && (
                    <a
                      href={settings.instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Instagram"
                      className="inline-flex items-center gap-2 rounded-lg border border-[#06451E]/20 px-3.5 py-2 text-xs font-semibold text-[#06451E] hover:bg-[#FFF5D6]"
                    >
                      <Instagram className="w-4 h-4" aria-hidden="true" />
                      <span>Instagram</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Contact Form */}
          <div className="lg:col-span-7 rounded-2xl bg-white border border-[#06451E]/15 p-6 sm:p-8">
            <h2 className="font-display text-2xl font-bold text-[#06451E]">
              Send Us a Message
            </h2>
            <p className="mt-1 text-sm text-[#173B20]/80">
              Have a question about bulk orders, ingredients, or delivery? Leave your details below.
            </p>

            {submitted ? (
              <div className="mt-6 rounded-xl bg-[#FFF5D6] border border-[#06451E]/20 p-6 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#06451E] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-[#06451E]">Message Received</p>
                  <p className="mt-1 text-sm text-[#173B20]/85">
                    Thank you for reaching out. Auntie&apos;s Secret will respond shortly.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="mt-3 text-xs font-semibold text-[#06451E] underline"
                  >
                    Send another message
                  </button>
                </div>
              </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {errorMsg && (
                <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  {errorMsg}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75 mb-1.5">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.customerNameMax}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm focus:border-[#06451E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75 mb-1.5">
                    Phone / WhatsApp
                  </label>
                  <input
                    type="tel"
                    maxLength={FIELD_LIMITS.customerPhoneMax}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm focus:border-[#06451E] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75 mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    maxLength={200}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm focus:border-[#06451E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75 mb-1.5">
                    Subject
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm focus:border-[#06451E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#173B20]/75 mb-1.5">
                  Message *
                </label>
                <textarea
                  rows={4}
                  required
                  maxLength={FIELD_LIMITS.messageMax}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-lg border border-[#173B20]/20 bg-[#FFFDF7] px-3.5 py-2.5 text-sm focus:border-[#06451E] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#06451E] px-6 py-3 min-h-[44px] text-sm font-semibold text-white hover:bg-[#173B20] disabled:opacity-60 transition-colors"
              >
                <Send className="w-4 h-4 text-[#F5B916]" aria-hidden="true" />
                <span>{submitting ? 'Sending...' : 'Send Message'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};

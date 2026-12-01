import emailjs from 'emailjs-com';

export type PublicContactSource =
  | 'contact_modal'
  | 'diagnostico'
  | 'estimador'
  | 'checklist_qa'
  | 'asistente_guiado'
  | 'pagina_servicio';

export interface SendPublicContactInput {
  fullName: string;
  email: string;
  phone?: string;
  company?: string;
  serviceInterest: string;
  source: PublicContactSource;
  message?: string;
  metadata?: Record<string, unknown>;
}

const EMAILJS_SERVICE_ID = 'service_4tnvqx8';
const EMAILJS_TEMPLATE_ID = 'template_jsty4d9';
const EMAILJS_USER_ID = 'UFG_EnlAJMQC_VCCO';

const SOURCE_LABELS: Record<PublicContactSource, string> = {
  contact_modal: 'Formulario Contacto',
  diagnostico: 'Diagnóstico Digital',
  estimador: 'Estimador de Alcance',
  checklist_qa: 'Checklist QA',
  asistente_guiado: 'Asistente Guiado',
  pagina_servicio: 'Página de Servicio',
};

/**
 * Sends a public inquiry directly via EmailJS without storing CRM records.
 */
export async function sendPublicContactEmail(input: SendPublicContactInput): Promise<boolean> {
  const cleanName = input.fullName.trim();
  const cleanEmail = input.email.trim();
  const cleanPhone = input.phone?.trim() || '';
  const cleanCompany = input.company?.trim() || '';
  const cleanMessage = input.message?.trim() || '';
  const serviceInterest = input.serviceInterest.trim() || 'General';

  try {
    const sourceLabel = SOURCE_LABELS[input.source] || input.source;
    const metaLines: string[] = [`[Origen: ${sourceLabel}]`, `[Interés: ${serviceInterest}]`];
    if (cleanCompany) metaLines.push(`[Empresa: ${cleanCompany}]`);
    if (cleanPhone) metaLines.push(`[Teléfono/WhatsApp: ${cleanPhone}]`);
    if (input.metadata && Object.keys(input.metadata).length > 0) {
      if (typeof input.metadata.score === 'number') {
        metaLines.push(`[Puntaje: ${input.metadata.score}/100]`);
      }
      if (input.metadata.summary) {
        metaLines.push(`[Resumen: ${String(input.metadata.summary)}]`);
      }
    }

    await emailjs.send(
      EMAILJS_SERVICE_ID,
      EMAILJS_TEMPLATE_ID,
      {
        fullName: cleanName,
        mailAddress: cleanEmail,
        message: `${metaLines.join(' ')}\n\n${cleanMessage}`.trim(),
      },
      EMAILJS_USER_ID
    );
    return true;
  } catch {
    return false;
  }
}

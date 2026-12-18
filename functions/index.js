// TODO: Automatic WhatsApp sending is intentionally not implemented yet.
// Skeleton only: wire this trigger to the WhatsApp Business Cloud API after
// configuring Meta Business, an approved template, and a Secret Manager token.
// Never place an access token in Firestore or browser-visible client code.
// See README.md > WhatsApp automatic delivery for the setup and cost notes.

// Example Firebase Functions v2 trigger shape (enable by installing the
// firebase-functions and firebase-admin packages in this functions directory):
// import { onDocumentCreated } from 'firebase-functions/v2/firestore';
// import { defineSecret } from 'firebase-functions/params';
// const whatsappAccessToken = defineSecret('WHATSAPP_ACCESS_TOKEN');
// export const sendWhatsAppOrderAlert = onDocumentCreated(
//   { document: 'restaurants/{rid}/orders/{oid}', secrets: [whatsappAccessToken] },
//   async (event) => {
//     const order = event.data?.data();
//     if (!order) return;
//     // TODO: read restaurant waOnOrder/waNumbers/waMessage settings.
//     // TODO: format with orderWhatsAppMessage-compatible fields.
//     // TODO: POST to Meta Graph API using the secret and approved template.
//     // TODO: record delivery status and handle retries/idempotency safely.
//   },
// );

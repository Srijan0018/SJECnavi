// Where UPI payments for Canteen and Lassi Corner orders go.
// The UPI ID is a public payment address (the same one inside a UPI QR code), not a secret. Change it here to
// send money to a different account; nothing else in the app needs to change.
export const UPI = {
  vpa: 'srijansrijank02@okaxis',
  payeeName: 'SJEC Food Order',   // shown by some UPI apps before they look up the registered name
  notePrefix: 'SJEC',
};

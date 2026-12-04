// Addresses are joined at render time so the public source has no plain mailbox.
const CONTACT_PARTS = [
  ['yileshi25', 'gmail', 'com'],
  ['Eileen00705', '163', 'com']
];

export function footerMailAddresses(){
  return CONTACT_PARTS.map(([local, host, tld]) => `${local}@${host}.${tld}`);
}

export function renderFooterMails(root = document){
  const slot = root.querySelector?.('#footer-mails');
  if(!slot) return;
  slot.querySelectorAll('a, .footer-mail-sep').forEach(node => node.remove());
  const scheme = ['mail', 'to:'].join('');
  footerMailAddresses().forEach((address, index) => {
    if(index){
      const sep = document.createElement('span');
      sep.className = 'footer-mail-sep';
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = '·';
      slot.append(sep);
    }
    const link = document.createElement('a');
    link.href = scheme + address;
    link.textContent = address;
    slot.append(link);
  });
}

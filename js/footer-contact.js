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
  slot.querySelectorAll('a').forEach(node => node.remove());
  const scheme = ['mail', 'to:'].join('');
  for(const address of footerMailAddresses()){
    const link = document.createElement('a');
    link.href = scheme + address;
    link.textContent = address;
    slot.append(link);
  }
}

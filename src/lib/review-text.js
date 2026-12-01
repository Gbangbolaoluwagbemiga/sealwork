// The exact text a client signs (ML-DSA-87, through QoreSign's message signing) to rate a freelancer. The server and
// every browser rebuild it from the fields, so a stored review can't claim a different job, rating or comment.
export const REVIEW_MAX = 280;
export function reviewText({ contract, job, freelancer, stars, comment }) {
  return [
    'Sealwork review v1',
    `Contract: ${String(contract).toLowerCase()}`,
    `Job: #${job}`,
    `Freelancer: ${String(freelancer).toLowerCase()}`,
    `Rating: ${stars}/5`,
    `Comment: ${comment ? String(comment) : '(none)'}`,
  ].join('\n');
}

// Home-page teaser for the forum. Kept apart from forum.js so the forum code loads only on forum routes.
export function forumBoardLink(t,E){
  return `<section class="section forum-board-link" aria-labelledby="forum-board-link-title">
    <h2 id="forum-board-link-title">${E(t('forumTitle'))}</h2><p>${E(t('forumIntro'))}</p>
    <a class="btn" href="#forum">${E(t('forumOpen'))} →</a></section>`;
}

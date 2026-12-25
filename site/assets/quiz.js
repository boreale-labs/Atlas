// quiz/ (site/quiz.html): where the link of a quiz leads (quiz/#<code>, explore/quizcode.js), so that a message shows the
// quiz and not the explorer. The code goes on to Play as it came: after the "#", which a browser sends to no one.
const code = location.hash.slice(1), box = document.querySelector(".challenge");
if (code) {
  // A visitor who chose no language on the site gets the browser's, as on the home page.
  const site = window.boreale, theirs = site && !site.lang && /^en/.test(document.documentElement.lang) && site.browser();
  location.replace(`${theirs ? `${box.dataset.base}${theirs}/explore/` : box.dataset.explore}#all/play?${new URLSearchParams({ quiz: code })}`);
}

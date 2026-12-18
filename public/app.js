// WetinNERCSay: app entry. Data and search arrive in later commits.
const answer = document.getElementById('answer');
document.getElementById('ask').addEventListener('submit', (e) => {
  e.preventDefault();
  answer.textContent = 'The order data is loading in the next update.';
});

function rankResidents(residents) {
  return [...residents]
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

module.exports = { rankResidents };
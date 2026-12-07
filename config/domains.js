const DEFAULT_DOMAINS = [
  { domain: 'myfloridacorporatefilings.com', group: 'FL' },
  { domain: 'myfloridacorporatefiling.com', group: 'FL' },
  { domain: 'myfloridacorpfilings.com', group: 'FL' },
  { domain: 'myfloridacorpfilingusa.com', group: 'FL' },
  { domain: 'myflcorpfiling.com', group: 'FL' },
  { domain: 'myflcorpfilings.com', group: 'FL' },
  { domain: 'myflcorporatefiling.com', group: 'FL' },
  { domain: 'myflcorporatefilings.com', group: 'FL' },
  { domain: 'flcorpfiling.com', group: 'FL' },
  { domain: 'flcorpfilings.com', group: 'FL' },
  { domain: 'corporatefilingsusa.com', group: 'USA' },
  { domain: 'corporatefilingusa.com', group: 'USA' },
  { domain: 'myflcorpfilingsusa.com', group: 'USA' },
  { domain: 'myflcorpfilingusa.com', group: 'USA' },
  { domain: 'myflcorporatefilingsusa.com', group: 'USA' },
  { domain: 'myflcorporatefilingusa.com', group: 'USA' },
  { domain: 'corpfilingsusa.com', group: 'USA' },
  { domain: 'corporateusafilings.com', group: 'USA' },
  { domain: 'corporateusafiling.com', group: 'USA' },
  { domain: 'corpusafilings.com', group: 'USA' },
  { domain: 'corpusafiling.com', group: 'USA' },
  { domain: 'usacorpfilings.com', group: 'USA' },
  { domain: 'myfloridacorpfiling.com', group: 'USA' },
  // Temporarily excluded: myfloridacorporationfilingusa.com.
];

function getDomains(group) {
  const domains = group
    ? DEFAULT_DOMAINS.filter((entry) => entry.group === group)
    : DEFAULT_DOMAINS;
  return domains.map((entry) => ({ ...entry }));
}

module.exports = {
  DEFAULT_DOMAINS,
  getDomains,
};

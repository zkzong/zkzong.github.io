'use strict';

const { escapeHTML, stripHTML, truncate } = require('hexo-util');

// NexT 8 removed the `auto_excerpt` theme option, so generate a short
// plain-text excerpt for posts that do not contain a `<!-- more -->` marker.
hexo.extend.filter.register('after_post_render', data => {
  if (data.layout !== 'post' || data.excerpt) return data;

  const text = stripHTML(data.content).trim();
  if (!text) return data;

  const summary = truncate(text, { length: 150, omission: '…' });
  data.excerpt = `<p>${escapeHTML(summary)}</p>`;
  return data;
}, 20);

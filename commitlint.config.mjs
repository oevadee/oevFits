export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Long lines in the body are fine: links and trailers don't wrap.
    'body-max-line-length': [0],
    'footer-max-line-length': [0],
  },
};

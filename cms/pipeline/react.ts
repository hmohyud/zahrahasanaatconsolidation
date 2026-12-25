/** The site's page code is written for Next, which supplies React to it. Outside Next it has to be put in reach by hand, before any of that code is loaded. */
import React from 'react';

(globalThis as any).React = React;

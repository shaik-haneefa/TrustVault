import { createTheme } from '@mui/material/styles';

const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#24152F', // Midnight Aubergine
      light: '#352040', // Deep Plum
      dark: '#180D20',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#9333EA', // Accessible Orchid CTA (>= 5.1:1 contrast with white)
      light: '#A855F7', // Electric Orchid accent
      dark: '#7E22CE',
      contrastText: '#FFFFFF',
    },
    success: {
      main: '#15803D',
      light: '#DCFCE7',
      dark: '#166534',
      contrastText: '#FFFFFF',
    },
    warning: {
      main: '#B45309',
      light: '#FEF3C7',
      dark: '#92400E',
      contrastText: '#FFFFFF',
    },
    error: {
      main: '#B91C1C',
      light: '#FEE2E2',
      dark: '#991B1B',
      contrastText: '#FFFFFF',
    },
    background: {
      default: '#F7F3EA', // Warm Ivory
      paper: '#FFFFFF', // Soft White
    },
    text: {
      primary: '#24152F',
      secondary: '#45404D', // Slate Text
    },
    divider: '#E8E1EB',
    trustvault: {
      aubergine: '#24152F',
      deepPlum: '#352040',
      electricOrchid: '#A855F7',
      orchidCta: '#9333EA',
      orchidSoft: '#F5EFF7',
      champagneLime: '#D6F36A',
      warmIvory: '#F7F3EA',
      ivoryTinted: '#FBF8F3',
      softWhite: '#FFFFFF',
      slateText: '#45404D',
      mutedText: '#5E5466',
      border: '#E8E1EB',
    },
  },
  typography: {
    fontFamily:
      "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif",
    h1: {
      fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
      fontWeight: 800,
      letterSpacing: '-0.025em',
    },
    h2: {
      fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
      fontWeight: 700,
      letterSpacing: '-0.02em',
    },
    h3: {
      fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
      fontWeight: 700,
      letterSpacing: '-0.02em',
    },
    h4: {
      fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
      fontWeight: 700,
      letterSpacing: '-0.015em',
    },
    h5: {
      fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
      fontWeight: 700,
      letterSpacing: '-0.01em',
    },
    h6: {
      fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
      fontWeight: 700,
      letterSpacing: '-0.005em',
    },
    subtitle1: {
      fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
      fontWeight: 600,
    },
    button: {
      textTransform: 'none',
      fontWeight: 600,
    },
  },
  shape: {
    borderRadius: 10,
  },
  components: {
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          borderRadius: 8,
          paddingInline: 18,
          paddingBlock: 8,
          transition:
            'background-color 150ms ease, border-color 150ms ease, box-shadow 150ms ease, transform 150ms ease',
        },
        containedSecondary: {
          backgroundColor: '#9333EA',
          color: '#FFFFFF',
          boxShadow: '0 1px 2px rgba(36, 21, 47, 0.12)',
          '&:hover': {
            backgroundColor: '#7E22CE',
            boxShadow: '0 4px 12px rgba(147, 51, 234, 0.24)',
          },
        },
        outlinedPrimary: {
          borderColor: '#D8CEE0',
          color: '#24152F',
          '&:hover': {
            borderColor: '#24152F',
            backgroundColor: '#F5EFF7',
          },
        },
      },
    },
    MuiCard: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          backgroundColor: '#FFFFFF',
          border: '1px solid #E8E1EB',
          borderRadius: 12,
          boxShadow: '0 1px 3px rgba(36, 21, 47, 0.05)',
          transition: 'border-color 160ms ease, box-shadow 160ms ease',
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          fontWeight: 600,
          borderRadius: 6,
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          fontSize: '0.74rem',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.045em',
          color: '#45404D',
          backgroundColor: '#F5EFF7',
          borderBottom: '1px solid #E8E1EB',
        },
        body: {
          borderBottom: '1px solid #EFEAF2',
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          backgroundColor: '#FFFFFF',
          transition: 'box-shadow 150ms ease',
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: '#D9CFE0',
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: '#A855F7',
          },
          '&.Mui-focused': {
            boxShadow: '0 0 0 3px rgba(168, 85, 247, 0.18)',
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 14,
          border: '1px solid #E8E1EB',
          boxShadow: '0 22px 44px -14px rgba(36, 21, 47, 0.24)',
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 10,
        },
      },
    },
  },
});

export default theme;

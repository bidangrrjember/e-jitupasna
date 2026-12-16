
      window.tailwind = window.tailwind || {};   /* CSS kini disusun di muka;
         objeknya tetap dibuat supaya baris di bawah tidak melempar, dan
         konfigurasinya tetap jadi rujukan saat CSS disusun ulang. */
      tailwind.config = {
        darkMode: "class",
        theme: {
          extend: {
            colors: {
              "primary": "#007BFF",
              "background-light": "#F6F7F9",
              "background-dark": "#121212",
              "card-light": "#FFFFFF",
              "card-dark": "#1E1E1E",
              "text-light": "#333333",
              "text-dark": "#EAEAEA",
              "border-light": "#E0E0E0",
              "border-dark": "#333333"
            },
            fontFamily: {
              "display": ["Inter", "sans-serif"]
            },
            borderRadius: {
              "DEFAULT": "0.75rem",
              "lg": "1rem",
              "xl": "1.5rem"
            },
          },
        },
      }
    
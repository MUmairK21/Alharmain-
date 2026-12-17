
function Footer({
  shopName = "Al Harmain Khushbo Mahal",
  language = "ur",
}) {
  return (
    <footer className="footer-note" language={language}>
      {shopName} · {language === "ur" ? "مقامی POS سسٹم" : "Local POS system"} · v1.0
    </footer>
  );
}

export default Footer;

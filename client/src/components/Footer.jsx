import React from "react";
import { CurrencyPicker } from "./LocalPrice";
import { Link, useLocation } from "react-router-dom";
import SocialIcons from "./SocialIcons";
import SponsorBanner from "./SponsorBanner";

const Footer = () => {
  const location = useLocation();
  const isHomePage = location.pathname === "/";

  return (
    <footer className="footer" style={{ 
      background: isHomePage ? "" : "#000",
    }}>
      <div style={{ width: "100%" }}>
        <div className="footer-inner" style={{ alignItems: 'flex-start' }}>

          {/* Brand */}
          <div className="footer-brand">
            <div style={{ marginBottom: 5, marginTop: -30 }}>
              <img loading="lazy" decoding="async" src="/images/ampex-logo.webp" alt="AMPEX World Records" width={512} height={512} style={{ height: 130, width: "auto", display: 'block', marginTop: 30, marginBottom: 14 }} />
            </div>
            <p style={{ color: "rgba(255,255,255,0.6)", fontSize: "13px", lineHeight: "1.6", marginBottom: "24px", maxWidth: "260px" }}>
              Structured divisions ensure fairness, increase participation, and scale record categories globally.
            </p>
            <div style={{ display: "flex", gap: "10px" }}>
              {/* AMPEX social accounts: Admin → System → Company & social links (an icon shows once its link is filled in) */}
              <SocialIcons size={18} />
            </div>
          </div>

          {/* Links */}
          <div className="footer-links-grid">
            {[
              { t: "PLATFORM", ls: ["Explore Records", "Try These Records", "Submit a Record", "Challenge a Record", "Leaderboard", "Membership & Pricing", "Join the Ampex Community"] },
              { t: "INFO", ls: ["About Us", "Contact Us", "Advertise With Us", "Verification Process", "Support / FAQs", "Appeal a Decision"] },
              { t: "LEGAL", ls: ["Terms of Service", "Privacy Policy", "Cookie Policy", "Adjudication Rules"] },
            ].map(col => (
              <div key={col.t}>
                <div className="footer-col-title" style={{ marginBottom: '20px', fontSize: '10px' }}>{col.t}</div>
                <ul className="footer-links" style={{ gap: '12px' }}>
                  {col.ls.map(l => {
                    let path = "#";
                    if (l === "About Us") path = "/about";
                    if (l === "Contact Us") path = "/contact";
                    if (l === "Advertise With Us") path = "/advertise";
                    if (l === "Join the Ampex Community") path = "/join";
                    if (l === "Explore Records") path = "/explore-records";
                    if (l === "Submit a Record") path = "/verify";
                    if (l === "Verification Process") path = "/process";
                    if (l === "Challenge a Record") path = "/challenge";
                    if (l === "Leaderboard") path = "/leaderboard";
                    if (l === "Support / FAQs") path = "/faq";
                    if (l === "Appeal a Decision") path = "/appeals";
                    if (l === "Privacy Policy") path = "/privacy";
                    if (l === "Terms of Service") path = "/terms";
                    if (l === "Cookie Policy") path = "/cookies";
                    if (l === "Adjudication Rules") path = "/rules";
                    if (l === "Membership & Pricing") path = "/elite";
                    if (l === "Try These Records") path = "/try-these-records";
                    
                    return (
                      <li key={l}>
                        <Link to={path} style={{ color: "rgba(255,255,255,0.7)", textDecoration: "none", fontSize: "13px", fontWeight: "500", transition: 'color 0.2s' }} onMouseEnter={(e) => e.currentTarget.style.color = "#FF6A00"} onMouseLeave={(e) => e.currentTarget.style.color = "rgba(255,255,255,0.7)"}>{l}</Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>

        </div>

        {/* Large Branding Image - Positioned at bottom right, partially off-screen for cool effect */}
        <img loading="lazy" decoding="async" 
          className="footer-hero-img"
          src="/images/footer-record-holder-2.webp"
          alt="AMPEX World Record holder with his certificate and medal"
          width={781}
          height={800}
          style={{
            position: 'absolute', 
            right: "0", 
            bottom: "0",
            width: 'auto', 
            height: '350px', 
            pointerEvents: 'none',
            zIndex: 1,
            opacity: 1
            // transparent cut-out photo (no background box); the links keep clear of it (index.css .footer-hero-img)
          }} 
        />

        {/* Bottom bar */}
        <SponsorBanner variant="compact" placements={["footer", "footer_sponsor"]} />
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} AMPEX World Records. All rights reserved.</span>
          <CurrencyPicker style={{ marginLeft: 16, position: "relative", zIndex: 2 }} />
        </div>

      </div>
    </footer>
  );
};

export default Footer;

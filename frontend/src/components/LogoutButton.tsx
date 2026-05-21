import { useNavigate } from "react-router-dom";

const Logout = () => {
  const navigate = useNavigate();

  const handleClick = async () => {
    try {
      const response = await fetch("/api/auth/logout", {
        credentials: "include",
      });
      const data = await response.json();
      void data; // awaited before navigate (REF-09 fix — do not reorder)
      navigate("/");
    } catch (error) {
      console.error(error);
    }
  };
  return <button onClick={handleClick}>Log Out</button>;
};

export { Logout };
export default Logout;

// Expose the logout handler for use as a DropdownMenuItem action
export function useLogoutHandler() {
  const navigate = useNavigate();
  return async () => {
    try {
      const response = await fetch("/api/auth/logout", {
        credentials: "include",
      });
      const data = await response.json();
      void data; // awaited before navigate (REF-09 fix — do not reorder)
      navigate("/");
    } catch (error) {
      console.error(error);
    }
  };
}
